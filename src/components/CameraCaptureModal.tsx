import {
  CameraView,
  useCameraPermissions,
  type CameraType,
} from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { PickedUploadFile } from '../services/authApi';

const COLORS = {
  bg: '#061C12',
  green: '#0F5132',
  gold: '#C9A227',
  white: '#FFFFFF',
  muted: '#C8D4CD',
  panel: 'rgba(6, 28, 18, 0.72)',
};

export interface CameraCaptureModalProps {
  visible: boolean;
  mode: 'selfie' | 'document';
  title?: string;
  onClose: () => void;
  onCapture: (file: PickedUploadFile) => void;
}

export default function CameraCaptureModal({
  visible,
  mode,
  title,
  onClose,
  onCapture,
}: CameraCaptureModalProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      {visible ? (
        <CameraCaptureContent
          mode={mode}
          title={title}
          onClose={onClose}
          onCapture={onCapture}
        />
      ) : null}
    </Modal>
  );
}

function CameraCaptureContent({
  mode,
  title,
  onClose,
  onCapture,
}: Omit<CameraCaptureModalProps, 'visible'>) {
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>(
    mode === 'selfie' ? 'front' : 'back'
  );
  const [cameraReady, setCameraReady] = useState(false);
  const [taking, setTaking] = useState(false);
  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const cameraRef = useRef<CameraView>(null);

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) {
      void requestPermission();
    }
  }, [permission, requestPermission]);

  const activeFacing: CameraType = mode === 'selfie' ? 'front' : facing;

  const handleTakePhoto = async () => {
    if (!cameraRef.current || !cameraReady || taking) return;
    setCaptureError(null);
    setTaking(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.65,
      });
      if (photo?.uri) {
        setCapturedUri(photo.uri);
      } else {
        setCaptureError('Impossible de capturer la photo. Réessayez.');
      }
    } catch {
      setCaptureError('Erreur de la caméra. Veuillez réessayer.');
    } finally {
      setTaking(false);
    }
  };

  const handleConfirm = () => {
    if (!capturedUri) return;
    const prefix = mode === 'selfie' ? 'selfie' : 'photo';
    onCapture({
      uri: capturedUri,
      name: `${prefix}-${Date.now()}.jpg`,
      mimeType: 'image/jpeg',
    });
    onClose();
  };

  const modalTitle =
    title ?? (mode === 'selfie' ? 'Prendre un selfie' : 'Prendre une photo');

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <Pressable
          onPress={onClose}
          hitSlop={12}
          style={styles.topBtn}
          accessibilityRole="button"
          accessibilityLabel="Fermer la caméra"
        >
          <Text style={styles.topBtnText}>✕</Text>
        </Pressable>
        <Text style={styles.topTitle}>{modalTitle}</Text>
        {mode === 'document' && !capturedUri && permission?.granted ? (
          <Pressable
            onPress={() =>
              setFacing((prev) => (prev === 'back' ? 'front' : 'back'))
            }
            hitSlop={12}
            style={styles.topBtn}
            accessibilityRole="button"
            accessibilityLabel="Changer de caméra"
          >
            <Text style={styles.flipText}>↻</Text>
          </Pressable>
        ) : (
          <View style={styles.topBtn} />
        )}
      </View>

      {!permission ? (
        <View style={styles.centerBox}>
          <ActivityIndicator color={COLORS.gold} size="large" />
        </View>
      ) : !permission.granted ? (
        <View style={styles.centerBox}>
          <Text style={styles.permissionTitle}>Accès à la caméra requis</Text>
          <Text style={styles.permissionText}>
            {mode === 'selfie'
              ? 'Autorisez la caméra pour activer la caméra avant et prendre votre selfie de profil.'
              : 'Autorisez la caméra pour photographier vos documents et réalisations.'}
          </Text>
          {permission.canAskAgain ? (
            <Pressable
              onPress={() => void requestPermission()}
              style={({ pressed }) => [
                styles.primaryBtn,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
            >
              <Text style={styles.primaryBtnText}>Autoriser la caméra</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => void Linking.openSettings()}
              style={({ pressed }) => [
                styles.primaryBtn,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
            >
              <Text style={styles.primaryBtnText}>Ouvrir les paramètres</Text>
            </Pressable>
          )}
        </View>
      ) : capturedUri ? (
        <View style={styles.previewWrap}>
          <Image
            source={{ uri: capturedUri }}
            style={styles.previewImage}
            resizeMode="contain"
          />
          <View style={styles.previewActions}>
            <Pressable
              onPress={() => setCapturedUri(null)}
              style={({ pressed }) => [
                styles.secondaryBtn,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryBtnText}>Reprendre</Text>
            </Pressable>
            <Pressable
              onPress={handleConfirm}
              style={({ pressed }) => [
                styles.primaryBtn,
                styles.confirmBtn,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
            >
              <Text style={styles.primaryBtnText}>Utiliser cette photo</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.cameraWrap}>
          <CameraView
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            facing={activeFacing}
            mirror={mode === 'selfie'}
            onCameraReady={() => setCameraReady(true)}
          />

          {mode === 'selfie' ? (
            <View pointerEvents="none" style={styles.selfieOverlay}>
              <View style={styles.selfieCircle} />
              <Text style={styles.guideText}>
                Caméra avant active · Placez votre visage au centre
              </Text>
            </View>
          ) : (
            <View pointerEvents="none" style={styles.docOverlay}>
              <View style={styles.docFrame} />
              <Text style={styles.guideText}>
                Cadrez bien le document dans la zone
              </Text>
            </View>
          )}

          <View style={styles.bottomControls}>
            {captureError ? (
              <Text style={styles.errorText}>{captureError}</Text>
            ) : null}
            <Pressable
              onPress={() => void handleTakePhoto()}
              disabled={!cameraReady || taking}
              style={({ pressed }) => [
                styles.shutterOuter,
                (!cameraReady || taking) && styles.shutterDisabled,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Prendre la photo"
            >
              <View style={styles.shutterInner}>
                {taking ? <ActivityIndicator color={COLORS.green} /> : null}
              </View>
            </Pressable>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  topBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBtnText: {
    color: COLORS.white,
    fontSize: 22,
    fontWeight: '600',
  },
  flipText: {
    color: COLORS.white,
    fontSize: 24,
    fontWeight: '700',
  },
  topTitle: {
    color: COLORS.white,
    fontSize: 17,
    fontWeight: '700',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  permissionTitle: {
    color: COLORS.white,
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 10,
  },
  permissionText: {
    color: COLORS.muted,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 24,
  },
  cameraWrap: {
    flex: 1,
    overflow: 'hidden',
    borderRadius: 20,
    marginHorizontal: 10,
    marginBottom: 10,
    backgroundColor: '#000000',
  },
  selfieOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 90,
  },
  selfieCircle: {
    width: 240,
    height: 300,
    borderRadius: 150,
    borderWidth: 2.5,
    borderColor: COLORS.gold,
    backgroundColor: 'transparent',
  },
  docOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 90,
  },
  docFrame: {
    width: '86%',
    height: 220,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: COLORS.gold,
  },
  guideText: {
    marginTop: 16,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: COLORS.panel,
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  bottomControls: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 24,
    alignItems: 'center',
  },
  errorText: {
    marginBottom: 12,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: 'rgba(179, 38, 30, 0.9)',
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '600',
  },
  shutterOuter: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 4,
    borderColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  shutterDisabled: {
    opacity: 0.45,
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewWrap: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  previewImage: {
    flex: 1,
    borderRadius: 18,
    backgroundColor: '#000000',
  },
  previewActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  primaryBtn: {
    minHeight: 52,
    paddingHorizontal: 22,
    borderRadius: 26,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtn: {
    flex: 1,
  },
  primaryBtnText: {
    color: COLORS.bg,
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryBtn: {
    minHeight: 52,
    paddingHorizontal: 20,
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.84,
  },
});
