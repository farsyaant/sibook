"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ReadingSessionController } from "./reading-session";

/**
 * Menjalankan sesi baca dengan kamera. Lihat README.md di folder ini untuk contoh lengkap.
 *
 *   const sesi = useReadingSession();
 *   <video ref={sesi.videoRef} autoPlay playsInline muted />
 *   <button onClick={() => sesi.start(userBook.id, 25)}>Mulai</button>
 */
export function useReadingSession() {
  const [controller] = useState(() => new ReadingSessionController());
  const snapshot = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getServerSnapshot
  );
  useEffect(() => () => controller.dispose(), [controller]);

  return {
    ...snapshot,
    videoRef: controller.attachVideo,
    start: controller.start,
    reopen: controller.reopen,
    pause: controller.pause,
    resume: controller.resume,
    checkProgress: controller.checkProgress,
    finish: controller.finish,
    cancel: controller.cancel,
  };
}
