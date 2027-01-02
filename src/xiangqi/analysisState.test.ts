import { describe, expect, it } from "vitest";
import {
    getEngineResultForFen,
    getLatestEngineLogs,
    markEnginesStopped,
    upsertEngineResult,
    type XiangqiEngineAnalysis,
    type XiangqiEngineResultsCache,
} from "./analysisState";

const FEN_A = "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1";
const FEN_B = "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C2C4/9/RNBAKABNR b - - 0 1";

const SAMPLE_ANALYSIS: XiangqiEngineAnalysis = {
    engineName: "Pikafish",
    bestmove: "h2e2",
    lines: [
        {
            multipv: 1,
            depth: 18,
            nodes: 120000,
            nps: 450000,
            score: "cp 32",
            pv: ["h2e2", "h9g7"],
        },
    ],
    logs: ["gui: go infinite", "engine: info depth 18 score cp 32 pv h2e2 h9g7"],
};

describe("xiangqi analysis state", () => {
    it("preserves analysis lines, progress, and logs when stopping analysis", () => {
        let cache: XiangqiEngineResultsCache = {};
        cache = upsertEngineResult(cache, "pikafish", {
            fen: FEN_A,
            requestId: "req-1",
            loading: true,
            progress: 65,
            analysis: SAMPLE_ANALYSIS,
        });

        const stopped = markEnginesStopped(cache);
        const result = getEngineResultForFen(stopped, "pikafish", FEN_A);

        expect(result).toBeDefined();
        expect(result?.loading).toBe(false);
        expect(result?.progress).toBe(65);
        expect(result?.analysis?.lines).toHaveLength(1);
        expect(result?.analysis?.lines[0].score).toBe("cp 32");
        expect(result?.analysis?.lines[0].depth).toBe(18);
        expect(getLatestEngineLogs(stopped, "pikafish", FEN_A)).toEqual(SAMPLE_ANALYSIS.logs);
    });

    it("does not leak previous FEN analysis onto a new unanalyzed FEN", () => {
        let cache: XiangqiEngineResultsCache = {};
        cache = upsertEngineResult(cache, "pikafish", {
            fen: FEN_A,
            requestId: "req-1",
            loading: false,
            progress: 100,
            analysis: SAMPLE_ANALYSIS,
        });

        expect(getEngineResultForFen(cache, "pikafish", FEN_B)).toBeUndefined();
        expect(getEngineResultForFen(cache, "pikafish", FEN_A)?.analysis).toEqual(SAMPLE_ANALYSIS);

        // Starting analysis on FEN_B should not copy FEN_A's analysis
        cache = upsertEngineResult(cache, "pikafish", {
            fen: FEN_B,
            requestId: "req-2",
            loading: true,
            progress: 0,
        });
        expect(getEngineResultForFen(cache, "pikafish", FEN_B)?.analysis).toBeUndefined();
        expect(getEngineResultForFen(cache, "pikafish", FEN_A)?.analysis).toEqual(SAMPLE_ANALYSIS);
    });

    it("preserves existing analysis when resuming on the same FEN", () => {
        let cache: XiangqiEngineResultsCache = {};
        cache = upsertEngineResult(cache, "pikafish", {
            fen: FEN_A,
            requestId: "req-1",
            loading: false,
            progress: 50,
            analysis: SAMPLE_ANALYSIS,
        });

        cache = upsertEngineResult(cache, "pikafish", {
            fen: FEN_A,
            requestId: "req-2",
            loading: true,
            progress: 0,
        });

        const resumed = getEngineResultForFen(cache, "pikafish", FEN_A);
        expect(resumed?.loading).toBe(true);
        expect(resumed?.analysis).toEqual(SAMPLE_ANALYSIS);
    });

    it("stops only the targeted engine when multiple engines exist", () => {
        let cache: XiangqiEngineResultsCache = {};
        cache = upsertEngineResult(cache, "e1", {
            fen: FEN_A,
            loading: true,
            progress: 40,
            analysis: SAMPLE_ANALYSIS,
        });
        cache = upsertEngineResult(cache, "e2", {
            fen: FEN_A,
            loading: true,
            progress: 30,
            analysis: SAMPLE_ANALYSIS,
        });

        const updated = markEnginesStopped(cache, ["e1"]);
        expect(getEngineResultForFen(updated, "e1", FEN_A)?.loading).toBe(false);
        expect(getEngineResultForFen(updated, "e1", FEN_A)?.analysis).toEqual(SAMPLE_ANALYSIS);
        expect(getEngineResultForFen(updated, "e2", FEN_A)?.loading).toBe(true);
    });

    it("falls back to latest engine logs when current FEN has no logs yet", () => {
        let cache: XiangqiEngineResultsCache = {};
        cache = upsertEngineResult(cache, "pikafish", {
            fen: FEN_A,
            loading: false,
            analysis: SAMPLE_ANALYSIS,
        });

        expect(getLatestEngineLogs(cache, "pikafish", FEN_B)).toEqual(SAMPLE_ANALYSIS.logs);
    });

    it("caps cached positions per engine", () => {
        let cache: XiangqiEngineResultsCache = {};
        for (let i = 0; i < 5; i += 1) {
            cache = upsertEngineResult(
                cache,
                "pikafish",
                {
                    fen: `fen-${i}`,
                    loading: false,
                },
                3,
            );
        }

        expect(Object.keys(cache.pikafish)).toEqual(["fen-2", "fen-3", "fen-4"]);
    });
});
