import { convertFileSrc } from "@tauri-apps/api/core";
import { BaseDirectory, resolveResource } from "@tauri-apps/api/path";
import { readFile } from "@tauri-apps/plugin-fs";
import { getDefaultStore } from "jotai";
import { soundCollectionAtom, soundVolumeAtom } from "@/state/atoms";

const POOL_SIZE = 5;
const MIN_SOUND_INTERVAL_MS = 75;

let audioPool: HTMLAudioElement[] | null = null;
let poolIndex = 0;
let lastTime = 0;

const soundUrlCache = new Map<string, string>();
const pendingSoundLoads = new Map<string, Promise<string | null>>();

export type SoundType = "Move" | "Capture" | "Check";

export function getSoundCandidatePaths(
    collection: string,
    capture: boolean,
    check: boolean,
): string[] {
    const primary: SoundType = check ? "Check" : capture ? "Capture" : "Move";
    const fallback: SoundType = capture ? "Capture" : "Move";
    const types: SoundType[] = primary === "Check" ? ["Check", fallback] : [primary];
    const normalizedCollection = collection?.trim() || "standard";
    const collections =
        normalizedCollection !== "standard" ? [normalizedCollection, "standard"] : ["standard"];

    const paths: string[] = [];
    for (const col of collections) {
        for (const type of types) {
            if (col === "standard" && type === "Check") continue;
            paths.push(`sound/${col}/${type}.mp3`);
        }
    }
    return paths;
}

export function normalizeSoundVolume(value: number): number {
    if (!Number.isFinite(value)) return 0.8;
    return Math.min(1, Math.max(0, value));
}

function getAudioPool(): HTMLAudioElement[] | null {
    if (typeof Audio === "undefined") return null;
    if (!audioPool) {
        audioPool = Array.from({ length: POOL_SIZE }, () => new Audio());
    }
    return audioPool;
}

async function resolveSoundUrl(resourcePath: string): Promise<string | null> {
    const cached = soundUrlCache.get(resourcePath);
    if (cached) return cached;

    const inFlight = pendingSoundLoads.get(resourcePath);
    if (inFlight) return inFlight;

    const loader = (async () => {
        try {
            const bytes = await readFile(resourcePath, { baseDir: BaseDirectory.Resource });
            if (bytes.byteLength > 0 && typeof URL !== "undefined" && "createObjectURL" in URL) {
                const blobUrl = URL.createObjectURL(
                    new Blob([new Uint8Array(bytes)], { type: "audio/mpeg" }),
                );
                soundUrlCache.set(resourcePath, blobUrl);
                return blobUrl;
            }
        } catch {
            // Fall back to asset protocol if resource fs read is unavailable.
        }

        try {
            const filePath = await resolveResource(resourcePath);
            const assetUrl = convertFileSrc(filePath);
            if (assetUrl) {
                soundUrlCache.set(resourcePath, assetUrl);
                return assetUrl;
            }
        } catch {
            // Tauri APIs unavailable (e.g., unit tests or browser preview).
        }

        return null;
    })().finally(() => {
        pendingSoundLoads.delete(resourcePath);
    });

    pendingSoundLoads.set(resourcePath, loader);
    return loader;
}

async function playCandidatePaths(paths: string[], volume: number): Promise<void> {
    const pool = getAudioPool();
    if (!pool) return;

    for (const path of paths) {
        const url = await resolveSoundUrl(path);
        if (!url) continue;

        const player = pool[poolIndex];
        poolIndex = (poolIndex + 1) % POOL_SIZE;

        try {
            player.pause();
            if (player.src !== url) {
                player.src = url;
            }
            try {
                player.currentTime = 0;
            } catch {
                // Ignore if audio metadata is not yet loaded.
            }
            player.volume = volume;
            await player.play();
            return;
        } catch {
            // Clear cached URL in case the asset/blob failed to decode and try next fallback.
            if (!url.startsWith("blob:")) {
                soundUrlCache.delete(path);
            }
        }
    }
}

export function playSound(capture: boolean, check: boolean) {
    const store = getDefaultStore();
    const volume = normalizeSoundVolume(store.get(soundVolumeAtom));
    if (volume <= 0) {
        return;
    }

    // Only play at most 1 sound every 75ms.
    const now = Date.now();
    if (now - lastTime < MIN_SOUND_INTERVAL_MS) {
        return;
    }
    lastTime = now;

    const collection = store.get(soundCollectionAtom);
    const candidates = getSoundCandidatePaths(collection, capture, check);
    if (candidates.length === 0) return;

    void playCandidatePaths(candidates, volume);
}
