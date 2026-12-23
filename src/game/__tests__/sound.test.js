import { Sound, onsetOf } from "../sound";

test("onsetOf skips the near silence an effect starts with", () => {
  expect(onsetOf([0, 0.001, -0.01, 0.5, 0], 2)).toBe(1.5);
  expect(onsetOf([0.3, 0.1], 100)).toBe(0);
  expect(onsetOf([0, 0, 0], 100)).toBe(0); // all quiet: play it as it is
});

test("without Web Audio every call is a harmless no-op", () => {
  const sound = new Sound(); // jsdom has no AudioContext
  expect(() => {
    sound.unlock();
    sound.setMusic(true);
    sound.rewind();
    sound.play("jump");
    sound.setOn(false);
    sound.destroy();
  }).not.toThrow();
});
