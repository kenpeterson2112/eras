import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/rules/commands.ts';
import { defaultSetup, newGame } from '../src/rules/new-game.ts';
import { playerView } from '../src/rules/sight.ts';
import type { GameState } from '../src/rules/state.ts';
import { reachable } from '../src/rules/units/movement.ts';
import { openRecord, SAVE_VERSION } from '../src/saves/format.ts';
import { deleteGame, listGames, loadGame, saveGame } from '../src/saves/store.ts';

const start = newGame({ ...defaultSetup('284113', 'small'), realm: 'Upper Nile' });
const onTurn = (turn: number): GameState => ({ ...start, turn });
const turnOf = async (id: string, turn?: number) => {
  const opened = await loadGame(id, turn);
  return opened.ok ? opened.state.turn : opened.reason;
};

describe('saves', () => {
  it('gives back exactly the game that was saved, mid turn', async () => {
    const scout = start.units.find((u) => u.civ === 0 && u.type === 'scout')!;
    const [to] = reachable(playerView(start, 0), scout).keys();
    const moved = applyCommand(start, 0, { type: 'move', unit: scout.id, to });
    if (!moved.ok) throw new Error(moved.reason);
    const { state } = moved;
    await saveGame('exact', start, true);
    await saveGame('exact', state, false);
    expect(await loadGame('exact')).toEqual({ ok: true, state });
    expect(await loadGame('exact', 1)).toEqual({ ok: true, state: start });
  });

  it('keeps the last five turns to go back to', async () => {
    for (let turn = 1; turn <= 8; turn++) await saveGame('five', onTurn(turn), true);
    expect((await listGames()).find((g) => g.id === 'five')).toMatchObject({ realm: 'Upper Nile', turn: 8, turns: [4, 5, 6, 7, 8] });
    expect(await turnOf('five')).toBe(8);
    expect(await turnOf('five', 5)).toBe(5);
    expect(await turnOf('five', 3)).toMatch(/missing/);
  });

  it('forgets the turns that were undone by going back', async () => {
    for (let turn = 1; turn <= 6; turn++) await saveGame('back', onTurn(turn), true);
    await saveGame('back', onTurn(4), true);
    expect((await listGames()).find((g) => g.id === 'back')?.turns).toEqual([2, 3, 4]);
    expect(await turnOf('back', 6)).toMatch(/missing/);
  });

  it('keeps games apart, and deletes only the one asked for', async () => {
    await saveGame('one', onTurn(2), true);
    await saveGame('two', onTurn(3), true);
    await deleteGame('one');
    expect(await turnOf('one')).toMatch(/missing/);
    expect(await turnOf('one', 2)).toMatch(/missing/);
    expect(await turnOf('two')).toBe(3);
    expect((await listGames()).map((g) => g.id)).not.toContain('one');
  });

  it('says so plainly when a save cannot be opened', () => {
    expect(openRecord(SAVE_VERSION, start).ok).toBe(true);
    expect(openRecord(SAVE_VERSION + 1, start)).toMatchObject({ reason: expect.stringMatching(/newer version/) });
    expect(openRecord(0, start)).toMatchObject({ reason: expect.stringMatching(/older version/) });
    const stage4 = { ...start, research: undefined, contested: undefined };
    expect(openRecord(3, stage4)).toMatchObject({ ok: true, state: { research: start.civs.map(() => ({ known: [], queue: [] })), contested: {} } });
    const known = ['pottery', 'hunting', 'mining', 'bronze-working'];
    const stage5 = { ...start, research: start.civs.map(() => ({ known, queue: ['trails'], spent: { trails: 9, archery: 4 }, saved: { trails: 3 }, spare: 1 })) };
    const opened = openRecord(4, stage5);
    // Hunting and Mining cost 32 and 64, and 9 more were on the way to Trails.
    expect(opened).toMatchObject({ ok: true, state: { contested: {} } });
    expect(opened.ok && opened.state.research[0]).toEqual({ known: ['pottery', 'bronze-working'], queue: [], spent: { archery: 4 }, saved: {}, places: {}, spare: 106 });
    const stage2 = { ...start, works: undefined, cities: [{ id: 90, civ: 1, name: 'Pella', tile: 5, size: 1 }] };
    const upgraded = openRecord(1, stage2);
    expect(upgraded).toMatchObject({ ok: true, state: { works: {}, cities: [{ name: 'Pella', wood: 0, buildings: ['palace'] }] } });
    const renamed = { ...start, units: [{ ...start.units[0], type: 'hoplites' }] };
    expect(openRecord(SAVE_VERSION, renamed)).toMatchObject({ reason: expect.stringMatching(/hoplites/) });
  });
});
