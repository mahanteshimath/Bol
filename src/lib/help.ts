import { AIR_HORN, announce } from './alexa';

let ctx: AudioContext | undefined;

/** A loud two-tone siren for about three seconds, made on the phone: works offline. */
function siren() {
  const ac = (ctx ??= new AudioContext());
  void ac.resume();
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'square';
  const t = ac.currentTime;
  for (let i = 0; i < 6; i++) osc.frequency.setValueAtTime(i % 2 ? 660 : 880, t + i * 0.5);
  gain.gain.setValueAtTime(0.6, t);
  gain.gain.setValueAtTime(0, t + 3);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + 3);
  navigator.vibrate?.([400, 200, 400, 200, 400]);
}

/**
 * HELP: the siren here at once, then every way to reach a caregiver in another room that is set
 * up. `skill` rings the Bol Alexa skill's doorbell; the demo passes nothing and stays offline.
 */
export function callForHelp(name: string, skill?: () => Promise<unknown>) {
  siren();
  if (!skill) return;
  announce(`${name} needs help now. ${name} pressed help on Bol.`, {
    language: 'en-IN',
    chime: AIR_HORN,
  });
  void skill().catch(() => undefined);
}
