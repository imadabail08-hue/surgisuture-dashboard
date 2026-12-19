import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useStore } from "@/store";
import { CameraIcon, LinkIcon, StopOctagonIcon } from "@/design/icons";
import { usePcInference, usePcCamera } from "./pc-camera-stream";

const pill = "hud-action px-3 py-1.5 text-xs font-bold";

export function CameraSourceSwitch() {
  const mode = useStore(s => s.visionSourceMode);
  const setMode = useStore(s => s.setVisionSourceMode);
  return <div role="group" aria-label="Source vidéo" className="flex flex-wrap gap-2 mb-2">
    <button type="button" aria-pressed={mode === "url"} className={pill + (mode === "url" ? " hud-primary" : "")} onClick={() => setMode("url")}><LinkIcon /> Lien Modèle (Jetson)</button>
    <button type="button" aria-pressed={mode === "pc_usb"} className={pill + (mode === "pc_usb" ? " hud-primary" : "")} onClick={() => setMode("pc_usb")}><CameraIcon /> Caméra PC (USB)</button>
  </div>;
}

export function PcCameraPanel() {
  const { video, message } = usePcCamera();
  const enabled = useStore(s => s.pcInferenceEnabled);
  const toggleInference = useStore(s => s.togglePcInference);
  const setMode = useStore(s => s.setVisionSourceMode);
  const { image, status } = usePcInference();
  const annotated = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = annotated.current;
    if (!canvas || !image?.width) return;
    if (canvas.width !== image.width || canvas.height !== image.height) {
      canvas.width = image.width; canvas.height = image.height;
    }
    canvas.getContext("2d")?.drawImage(image, 0, 0);
  }, [image]);
  const id = useStore(s => s.pcCameraDeviceId);
  const setId = useStore(s => s.setPcCameraDeviceId);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const preview = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!media?.enumerateDevices) return;
    let generation = 0;
    const refresh = async () => {
      const ticket = ++generation;
      try {
        const list = await media.enumerateDevices();
        if (ticket === generation) setDevices(list.filter(d => d.kind === "videoinput" && d.deviceId));
      } catch { if (ticket === generation) setDevices([]); }
    };
    void refresh();
    media.addEventListener("devicechange", refresh);
    return () => { generation++; media.removeEventListener("devicechange", refresh); };
  }, [video]);
  useEffect(() => {
    const el = preview.current;
    if (!el) return;
    el.srcObject = video?.srcObject ?? null;
    return () => { el.srcObject = null; };
  }, [video]);
  return <div className="rounded-2xl border border-line bg-surface p-3 text-ink space-y-2">
    <div className="flex flex-wrap items-center gap-2">
      <label className="font-bold text-xs">Caméra PC (USB) <select value={id ?? ""} onChange={e => setId(e.target.value || null)} className="rounded-full border border-line bg-surface px-2 py-1 text-ink">
        <option value="">Caméra par défaut</option>
        {id && !devices.some(d => d.deviceId === id) && <option value={id}>Caméra sélectionnée</option>}
        {devices.map((d,i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Caméra ${i + 1}`}</option>)}
      </select></label>
      <button type="button" aria-pressed={enabled} onClick={toggleInference}
        className={pill + (enabled ? " hud-primary" : "")}>Modèle IA live</button>
      <button type="button" onClick={() => setMode("url")} className={pill + " hud-danger"}>
        <StopOctagonIcon /> Arrêter caméra</button>
      <span role="status" className="rounded-full bg-mint px-2 py-1 text-xs font-bold text-brandtext">
        {!enabled ? "Caméra brute" : status === "connected" ? "IA connectée (session séparée)"
          : status === "unavailable" ? "Caméra brute · serveur IA indisponible" : "En attente du modèle IA"}
      </span>
    </div>
    <div className="relative w-full aspect-video max-h-[46vh] rounded-xl overflow-hidden bg-[#081820]">
      <video ref={preview} muted playsInline autoPlay className="absolute inset-0 w-full h-full object-cover object-center" />
      {video && enabled && image && <canvas ref={annotated} aria-label="Image annotée par le modèle spark-20d1"
        className="absolute inset-0 w-full h-full object-cover object-center" />}
      {message && <p role="status" className="absolute inset-0 grid place-items-center px-4 text-center text-sm text-white">{message}</p>}
    </div>
  </div>;
}
