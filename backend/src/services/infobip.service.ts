import { AppError } from '../utils/errors';
import { maskPhone } from '../utils/phone';

export interface InfobipConfig {
  baseUrl: string;
  apiKey: string;
  sender: string;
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

const ACCEPTED_STATUS_NAMES = new Set(['PENDING_ACCEPTED', 'DELIVERED']);

export type SendSmsFn = (toE164: string, text: string) => Promise<void>;

/**
 * Crée le client d'envoi SMS Infobip.
 * Ne jamais logger le contenu `text` (qui contient l'OTP) ni la clé API.
 */
export function createInfobipService(
  config: InfobipConfig,
  fetchImpl: typeof fetch = fetch
): { sendSms: SendSmsFn } {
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

    const msgStatus = payload?.messages?.[0]?.status;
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
  }

  return { sendSms };
}
