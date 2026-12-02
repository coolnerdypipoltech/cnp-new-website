import {
  MAX_ENTRIES,
  NAME_MAX,
  createLocalLeaderboard,
  sanitizeName,
} from "../leaderboard";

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

describe("sanitizeName", () => {
  test("uppercases, strips junk and caps the length", () => {
    expect(sanitizeName("  dylan  ")).toBe("DYLAN");
    expect(sanitizeName("a<b>c!")).toBe("ABC");
    expect(sanitizeName("x".repeat(40))).toHaveLength(NAME_MAX);
    expect(sanitizeName("a    b")).toBe("A B");
    expect(sanitizeName(null)).toBe("");
    expect(sanitizeName("ñandú")).toBe("AND");
  });
});

describe("local leaderboard", () => {
  test("starts empty and rejects a zero score", async () => {
    const lb = createLocalLeaderboard({ storage: memoryStorage() });
    expect(await lb.getTop()).toEqual([]);
    expect(await lb.qualifies(0)).toBe(false);
    expect(await lb.qualifies(10)).toBe(true);
  });

  test("keeps scores sorted and returns the rank", async () => {
    const lb = createLocalLeaderboard({ storage: memoryStorage() });
    await lb.submit("amy", 500);
    await lb.submit("bob", 900);
    const { rank, entries } = await lb.submit("cat", 700);
    expect(rank).toBe(2);
    expect(entries.map((e) => e.name)).toEqual(["BOB", "CAT", "AMY"]);
  });

  test("older score wins a tie", async () => {
    const lb = createLocalLeaderboard({ storage: memoryStorage() });
    await lb.submit("first", 300);
    const { rank } = await lb.submit("second", 300);
    expect(rank).toBe(2);
  });

  test("only the top MAX_ENTRIES survive and the cut-off is enforced", async () => {
    const lb = createLocalLeaderboard({ storage: memoryStorage() });
    for (let i = 1; i <= MAX_ENTRIES; i++) await lb.submit("p" + i, i * 100);
    expect((await lb.getTop()).length).toBe(MAX_ENTRIES);
    expect(await lb.qualifies(100)).toBe(false); // ties the last place: not enough
    expect(await lb.qualifies(101)).toBe(true);

    const low = await lb.submit("late", 50);
    expect(low.rank).toBeNull();
    const high = await lb.submit("star", 5000);
    expect(high.rank).toBe(1);
    const top = await lb.getTop();
    expect(top).toHaveLength(MAX_ENTRIES);
    expect(top.some((e) => e.name === "P1")).toBe(false); // lowest one was pushed out
  });

  test("blank names are saved as ???", async () => {
    const lb = createLocalLeaderboard({ storage: memoryStorage() });
    const { entry } = await lb.submit("   ", 10);
    expect(entry.name).toBe("???");
  });

  test("persists across instances", async () => {
    const storage = memoryStorage();
    await createLocalLeaderboard({ storage }).submit("zed", 1234);
    const again = await createLocalLeaderboard({ storage }).getTop();
    expect(again[0]).toMatchObject({ name: "ZED", score: 1234 });
  });

  test("survives corrupt or hostile storage contents", async () => {
    const key = "k";
    for (const bad of ["{nope", "42", '{"a":1}', '[{"name":5},null,"x"]']) {
      const lb = createLocalLeaderboard({
        storage: memoryStorage({ [key]: bad }),
        key,
      });
      expect(await lb.getTop()).toEqual([]);
    }
    const lb = createLocalLeaderboard({
      storage: memoryStorage({
        [key]: JSON.stringify([
          { name: "<img>", score: 99, createdAt: 1 },
          { name: "ok", score: "nope" },
        ]),
      }),
      key,
    });
    expect(await lb.getTop()).toMatchObject([{ name: "IMG", score: 99 }]);
  });

  test("does not throw when storage refuses to write", async () => {
    const storage = memoryStorage();
    storage.setItem = () => {
      throw new Error("quota");
    };
    const lb = createLocalLeaderboard({ storage });
    await expect(lb.submit("amy", 10)).resolves.toMatchObject({ rank: 1 });
  });
});
