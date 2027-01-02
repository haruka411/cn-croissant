export type XiangqiEngineLine = {
    multipv: number;
    depth: number;
    nodes?: number;
    nps?: number;
    score: string;
    pv: string[];
};

export type XiangqiEngineAnalysis = {
    engineName: string;
    bestmove: string;
    lines: XiangqiEngineLine[];
    logs: string[];
};

export type XiangqiEngineResult = {
    fen: string;
    requestId?: string;
    loading: boolean;
    progress?: number;
    error?: string;
    analysis?: XiangqiEngineAnalysis;
};

export type XiangqiEngineResultsCache = Record<string, Record<string, XiangqiEngineResult>>;

const MAX_CACHED_POSITIONS_PER_ENGINE = 64;

export function getEngineResultForFen(
    cache: XiangqiEngineResultsCache,
    engineId: string,
    fen: string,
): XiangqiEngineResult | undefined {
    return cache[engineId]?.[fen];
}

export function upsertEngineResult(
    cache: XiangqiEngineResultsCache,
    engineId: string,
    result: XiangqiEngineResult,
    maxPositionsPerEngine = MAX_CACHED_POSITIONS_PER_ENGINE,
): XiangqiEngineResultsCache {
    const existingForEngine = cache[engineId] ?? {};
    const existingForFen = existingForEngine[result.fen];
    const merged: XiangqiEngineResult = {
        ...result,
        analysis: result.analysis ?? existingForFen?.analysis,
    };

    const nextForEngine: Record<string, XiangqiEngineResult> = {};
    for (const [fen, entry] of Object.entries(existingForEngine)) {
        if (fen !== result.fen) {
            nextForEngine[fen] = entry;
        }
    }
    nextForEngine[result.fen] = merged;

    const keys = Object.keys(nextForEngine);
    if (keys.length > maxPositionsPerEngine) {
        const overflow = keys.length - maxPositionsPerEngine;
        for (const staleKey of keys.slice(0, overflow)) {
            delete nextForEngine[staleKey];
        }
    }

    return {
        ...cache,
        [engineId]: nextForEngine,
    };
}

export function markEnginesStopped(
    cache: XiangqiEngineResultsCache,
    engineIds?: Iterable<string>,
): XiangqiEngineResultsCache {
    const targetIds = engineIds ? new Set(engineIds) : null;
    let changed = false;
    const nextCache: XiangqiEngineResultsCache = { ...cache };

    for (const [engineId, entries] of Object.entries(cache)) {
        if (targetIds && !targetIds.has(engineId)) continue;
        let engineChanged = false;
        const nextEntries: Record<string, XiangqiEngineResult> = { ...entries };
        for (const [fen, entry] of Object.entries(entries)) {
            if (entry.loading) {
                nextEntries[fen] = { ...entry, loading: false };
                engineChanged = true;
            }
        }
        if (engineChanged) {
            nextCache[engineId] = nextEntries;
            changed = true;
        }
    }

    return changed ? nextCache : cache;
}

export function getLatestEngineLogs(
    cache: XiangqiEngineResultsCache,
    engineId: string,
    currentFen: string,
): string[] {
    const currentLogs = cache[engineId]?.[currentFen]?.analysis?.logs;
    if (currentLogs && currentLogs.length > 0) return currentLogs;

    const entries = Object.values(cache[engineId] ?? {});
    for (let index = entries.length - 1; index >= 0; index -= 1) {
        const logs = entries[index]?.analysis?.logs;
        if (logs && logs.length > 0) return logs;
    }
    return [];
}
