import { beforeEach, describe, expect, it, vi } from "vitest";

const playSoundMock = vi.hoisted(() => vi.fn());

vi.mock("@/utils/sound", () => ({
    playSound: playSoundMock,
}));

import { createXiangqiStore } from "./store";
import { parseUciMove } from "./xiangqi";

describe("xiangqi store move sounds", () => {
    beforeEach(() => {
        playSoundMock.mockClear();
    });

    it("plays sound on normal move, capture, and check", () => {
        const store = createXiangqiStore();
        store.getState().makeMove(parseUciMove("h2e2")!);
        expect(playSoundMock).toHaveBeenLastCalledWith(false, false);

        // Position where red rook captures black horse and gives check to black king.
        store.getState().setFen("4k4/9/9/9/4n4/9/9/9/4R4/3K5 w - - 0 1");
        store.getState().makeMove(parseUciMove("e1e5")!);
        expect(playSoundMock).toHaveBeenLastCalledWith(true, true);
    });

    it("respects sound: false when batch-syncing moves", () => {
        const store = createXiangqiStore();
        store.getState().makeMove(parseUciMove("h2e2")!, { sound: false });
        expect(playSoundMock).not.toHaveBeenCalled();
    });

    it("plays capture/check sound when stepping forward with goToNext", () => {
        const store = createXiangqiStore();
        store.getState().setFen("4k4/9/9/9/4n4/9/9/9/4R4/3K5 w - - 0 1");
        store.getState().makeMove(parseUciMove("e1e5")!, { sound: false });
        store.getState().goToStart();
        playSoundMock.mockClear();

        store.getState().goToNext();
        expect(playSoundMock).toHaveBeenCalledTimes(1);
        expect(playSoundMock).toHaveBeenCalledWith(true, true);
    });
});
