import { createLocalStats } from "../stats";

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = String(v);
    },
    removeItem: (k) => {
      delete data[k];
    },
  };
}

describe("global coin counter", () => {
  test("starts at zero and accumulates across runs", async () => {
    const stats = createLocalStats({ storage: memoryStorage() });
    expect(await stats.getTotalCoins()).toBe(0);
    expect(await stats.addCoins(12)).toBe(12);
    expect(await stats.addCoins(5)).toBe(17);
    expect(await stats.getTotalCoins()).toBe(17);
  });

  test("persists in storage between sessions", async () => {
    const storage = memoryStorage();
    await createLocalStats({ storage }).addCoins(40);
    expect(await createLocalStats({ storage }).getTotalCoins()).toBe(40);
  });

  test("ignores junk amounts and never goes negative", async () => {
    const stats = createLocalStats({ storage: memoryStorage() });
    await stats.addCoins(10);
    expect(await stats.addCoins(-5)).toBe(10);
    expect(await stats.addCoins(NaN)).toBe(10);
    expect(await stats.addCoins("3")).toBe(13);
    expect(await stats.addCoins(2.9)).toBe(15);
  });

  test("survives corrupt storage and a storage that refuses to write", async () => {
    for (const bad of ["{nope", "null", '{"coins":"x"}', '{"coins":-4}']) {
      const stats = createLocalStats({ storage: memoryStorage({ k: bad }), key: "k" });
      expect(await stats.getTotalCoins()).toBe(0);
    }
    const storage = memoryStorage();
    storage.setItem = () => {
      throw new Error("quota");
    };
    const stats = createLocalStats({ storage });
    await expect(stats.addCoins(3)).resolves.toBe(3);
  });
});

describe("spending coins", () => {
  test("takes the price off the total when there is enough", async () => {
    const stats = createLocalStats({ storage: memoryStorage() });
    await stats.addCoins(130);
    expect(await stats.spendCoins(100)).toEqual({ ok: true, total: 30 });
    expect(await stats.getTotalCoins()).toBe(30);
  });

  test("refuses when there is not enough and takes nothing", async () => {
    const stats = createLocalStats({ storage: memoryStorage() });
    await stats.addCoins(99);
    expect(await stats.spendCoins(100)).toEqual({ ok: false, total: 99 });
    expect(await stats.getTotalCoins()).toBe(99);
  });

  test("can spend every last coin, and the balance persists", async () => {
    const storage = memoryStorage();
    const stats = createLocalStats({ storage });
    await stats.addCoins(250);
    expect((await stats.spendCoins(250)).ok).toBe(true);
    expect(await createLocalStats({ storage }).getTotalCoins()).toBe(0);
  });

  test("junk prices never create or destroy coins", async () => {
    const stats = createLocalStats({ storage: memoryStorage() });
    await stats.addCoins(50);
    for (const bad of [-20, NaN, "x", undefined]) {
      expect(await stats.spendCoins(bad)).toEqual({ ok: true, total: 50 });
    }
    expect(await stats.getTotalCoins()).toBe(50);
  });
});
