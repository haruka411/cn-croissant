import { describe, expect, it } from "vitest";
import { getSoundCandidatePaths, normalizeSoundVolume } from "../sound";

describe("sound utilities", () => {
    it("resolves standard collection paths without non-existent Check.mp3", () => {
        expect(getSoundCandidatePaths("standard", false, false)).toEqual([
            "sound/standard/Move.mp3",
        ]);
        expect(getSoundCandidatePaths("standard", true, false)).toEqual([
            "sound/standard/Capture.mp3",
        ]);
        expect(getSoundCandidatePaths("standard", false, true)).toEqual([
            "sound/standard/Move.mp3",
        ]);
        expect(getSoundCandidatePaths("standard", true, true)).toEqual([
            "sound/standard/Capture.mp3",
        ]);
    });

    it("falls back from Check to Move/Capture and then to standard collection", () => {
        expect(getSoundCandidatePaths("woodland", false, true)).toEqual([
            "sound/woodland/Check.mp3",
            "sound/woodland/Move.mp3",
            "sound/standard/Move.mp3",
        ]);
        expect(getSoundCandidatePaths("woodland", true, true)).toEqual([
            "sound/woodland/Check.mp3",
            "sound/woodland/Capture.mp3",
            "sound/standard/Capture.mp3",
        ]);
        expect(getSoundCandidatePaths("piano", false, false)).toEqual([
            "sound/piano/Move.mp3",
            "sound/standard/Move.mp3",
        ]);
    });

    it("clamps volume into [0, 1] and handles non-finite inputs", () => {
        expect(normalizeSoundVolume(0.5)).toBe(0.5);
        expect(normalizeSoundVolume(-1)).toBe(0);
        expect(normalizeSoundVolume(2)).toBe(1);
        expect(normalizeSoundVolume(Number.NaN)).toBe(0.8);
    });
});
