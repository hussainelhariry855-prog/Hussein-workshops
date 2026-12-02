import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, CheckCircle2, KeyRound, Upload, X } from 'lucide-react';
import { apiRequest } from '../api';
import { Language } from '../types';

interface QrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  token: string;
  lang: Language;
  onSuccess: (workshopTitle: string) => void;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  isOpen,
  onClose,
  token,
  lang,
  onSuccess,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const stopCamera = () => {
    const stream = videoRef.current?.srcObject as MediaStream | null;
    if (stream) {
      stream.getTracks().forEach((tr) => tr.stop());
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setStatusMsg(null);
      setErrorMsg(null);
      setManualCode('');
    }
    return () => stopCamera();
  }, [isOpen]);

  const verifyPayload = async (payload: string) => {
    if (!payload.trim() || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{ ok: boolean; workshop_title: string }>(
        '/api/registrations/verify-qr',
        {
          method: 'POST',
          token,
          body: { payload: payload.trim() },
        }
      );
      stopCamera();
      setStatusMsg(
        lang === 'ar'
          ? `تم تأكيد الحضور لورشة: ${res.workshop_title}`
          : `Attendance verified for: ${res.workshop_title}`
      );
      onSuccess(res.workshop_title);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (!cameraActive) return;
    let rafId = 0;
    let active = true;

    const scanFrame = () => {
      if (!active) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height);
          if (code?.data) {
            void verifyPayload(code.data);
            return;
          }
        }
      }
      rafId = requestAnimationFrame(scanFrame);
    };

    rafId = requestAnimationFrame(scanFrame);
    return () => {
      active = false;
      cancelAnimationFrame(rafId);
    };
  }, [cameraActive]);

  const startCamera = async () => {
    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setCameraActive(true);
      }
    } catch {
      setErrorMsg(
        lang === 'ar'
          ? 'تعذر الوصول إلى الكاميرا. يمكنك رفع صورة رمز QR أو إدخال رمز الورشة يدوياً.'
          : 'Camera unavailable in this browser. Upload a QR image or enter the session code below.'
      );
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height);
        if (decoded?.data) {
          void verifyPayload(decoded.data);
        } else {
          setErrorMsg(
            lang === 'ar' ? 'لم يتم العثور على رمز QR صالح في الصورة.' : 'No valid QR code detected in image.'
          );
        }
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
          <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'ar' ? 'تأكيد الحضور عبر رمز QR' : 'Verify Session Attendance'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-950 dark:border-slate-800">
            {cameraActive ? (
              <div className="relative aspect-video w-full">
                <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
                <canvas ref={canvasRef} className="hidden" />
              </div>
            ) : (
              <div className="flex aspect-video flex-col items-center justify-center gap-3 p-6 text-center text-slate-300">
                <Camera className="h-8 w-8 text-blue-400" />
                <p className="max-w-xs text-xs text-slate-400">
                  {lang === 'ar'
                    ? 'استخدم الكاميرا لمسح رمز QR المعروض في قاعة الورشة أو ارفع صورة الرمز.'
                    : 'Point your camera at the workshop hall QR code or upload a QR image.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={startCamera}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {lang === 'ar' ? 'تشغيل الكاميرا' : 'Start Camera'}
                  </button>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-100 hover:bg-slate-700">
                    <Upload className="h-3.5 w-3.5" />
                    {lang === 'ar' ? 'رفع صورة QR' : 'Upload QR Image'}
                    <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                  </label>
                </div>
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void verifyPayload(manualCode);
            }}
            className="space-y-2"
          >
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {lang === 'ar'
                ? 'أو أدخل رمز الجلسة المباشر (مثال: WH-EDGE-2026-8841)'
                : 'Or enter session attendance code (e.g., WH-EDGE-2026-8841)'}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="WH-EDGE-2026-8841"
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={submitting || !manualCode.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-700"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {lang === 'ar' ? 'تأكيد' : 'Verify'}
              </button>
            </div>
          </form>

          {statusMsg && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              {errorMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
