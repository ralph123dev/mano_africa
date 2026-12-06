import { AppError } from '../utils/errors';
import { maskPhone } from '../utils/phone';

export interface InfobipConfig {
  baseUrl: string;
  apiKey: string;
  sender: string;
  deliveryCheckDelayMs?: number;
}

interface InfobipMessageResponse {
  messages?: Array<{
    messageId?: string;
    status?: {
      groupId?: number;
      groupName?: string;
      id?: number;
      name?: string;
      description?: string;
    };
    destination?: string;
  }>;
  requestError?: {
    serviceException?: {
      messageId?: string;
      text?: string;
    };
  };
}

interface InfobipLogsResponse {
  results?: Array<{
    messageId?: string;
    status?: {
      groupName?: string;
      name?: string;
      description?: string;
    };
    error?: {
      name?: string;
      description?: string;
    };
  }>;
}

const ACCEPTED_STATUS_NAMES = new Set(['PENDING_ACCEPTED', 'DELIVERED']);
const REJECTED_GROUP_NAMES = new Set(['REJECTED', 'UNDELIVERABLE']);
const DEFAULT_DELIVERY_CHECK_DELAY_MS = 900;

export type SendSmsFn = (toE164: string, text: string) => Promise<void>;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Crée le client d'envoi SMS Infobip.
 * Ne jamais logger le contenu `text` (qui contient l'OTP) ni la clé API.
 */
export function createInfobipService(
  config: InfobipConfig,
  fetchImpl: typeof fetch = fetch
): { sendSms: SendSmsFn } {
  const deliveryCheckDelayMs =
    config.deliveryCheckDelayMs ?? DEFAULT_DELIVERY_CHECK_DELAY_MS;

  async function verifyAcceptedMessage(
    messageId: string,
    toE164: string
  ): Promise<void> {
    if (deliveryCheckDelayMs > 0) {
      await sleep(deliveryCheckDelayMs);
    }

    const logUrl = `https://${config.baseUrl}/sms/1/logs?messageId=${encodeURIComponent(
      messageId
    )}`;

    let logResponse: Response;
    try {
      logResponse = await fetchImpl(logUrl, {
        method: 'GET',
        headers: {
          Authorization: `App ${config.apiKey}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(4_000),
      });
    } catch {
      // Si l'endpoint de logs est indisponible ou lent, ne pas invalider l'envoi déjà accepté.
      return;
    }

    if (!logResponse.ok) {
      return;
    }

    let logPayload: InfobipLogsResponse | null = null;
    try {
      logPayload = (await logResponse.json()) as InfobipLogsResponse;
    } catch {
      return;
    }

    const entry = logPayload?.results?.[0];
    const groupName = entry?.status?.groupName ?? '';
    if (!REJECTED_GROUP_NAMES.has(groupName)) {
      return;
    }

    const statusName = entry?.status?.name ?? 'UNKNOWN';
    const errorName = entry?.error?.name ?? 'UNKNOWN';
    const errorDesc = entry?.error?.description ?? entry?.status?.description ?? 'aucun détail';

    console.error(
      `[Infobip] Livraison rejetée (${statusName} / ${errorName}) vers ${maskPhone(
        toE164
      )}: ${errorDesc}`
    );

    throw new AppError(
      502,
      "Impossible d'envoyer le code de vérification pour le moment. Veuillez réessayer."
    );
  }

  async function sendSms(toE164: string, text: string): Promise<void> {
    const destination = toE164.replace(/^\+/, '');
    const endpoint = `https://${config.baseUrl}/sms/3/messages`;

    let response: Response;
    try {
      response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `App ${config.apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          messages: [
            {
              sender: config.sender,
              destinations: [{ to: destination }],
              content: { text },
            },
          ],
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Erreur réseau inconnue';
      console.error(`[Infobip] Échec réseau vers ${maskPhone(toE164)}: ${reason}`);
      throw new AppError(
        502,
        "Impossible d'envoyer le code de vérification pour le moment. Veuillez réessayer."
      );
    }

    let payload: InfobipMessageResponse | null = null;
    try {
      payload = (await response.json()) as InfobipMessageResponse;
    } catch {
      payload = null;
    }

    if (!response.ok) {
      const errId = payload?.requestError?.serviceException?.messageId ?? 'HTTP_ERROR';
      console.error(
        `[Infobip] Erreur API HTTP ${response.status} (${errId}) vers ${maskPhone(toE164)}`
      );
      throw new AppError(
        502,
        "Impossible d'envoyer le code de vérification pour le moment. Veuillez réessayer."
      );
    }

    const firstMessage = payload?.messages?.[0];
    const msgStatus = firstMessage?.status;
    const statusName = msgStatus?.name ?? '';

    if (!ACCEPTED_STATUS_NAMES.has(statusName)) {
      console.error(
        `[Infobip] Statut de livraison non accepté (${statusName || 'UNKNOWN'} / ${
          msgStatus?.groupName ?? 'UNKNOWN'
        }) vers ${maskPhone(toE164)}: ${msgStatus?.description ?? 'aucun détail'}`
      );
      throw new AppError(
        502,
        "Impossible d'envoyer le code de vérification pour le moment. Veuillez réessayer."
      );
    }

    if (statusName === 'PENDING_ACCEPTED' && firstMessage?.messageId) {
      await verifyAcceptedMessage(firstMessage.messageId, toE164);
    }
  }

  return { sendSms };
}
