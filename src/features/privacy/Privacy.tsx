import { Link } from 'react-router-dom';

const sections: [string, string[]][] = [
  [
    'What Bol keeps',
    [
      'Their first name, age and languages.',
      'The cards on the board: the words, the photos you take and the voice recordings you make.',
      'How many times each card was tapped, by day and hour. Bol never listens to the room.',
      'The weekly reports, and the email addresses you share a board with.',
    ],
  ],
  [
    'Where it lives',
    [
      'In the Amazon Web Services (AWS) account of whoever runs this copy of Bol. Photos and recordings sit in a private folder that only your sign-in can open; there are no public links.',
      'A copy of the board stays on your phone so it works without the internet. Signing out removes it.',
    ],
  ],
  [
    'Who can see it',
    [
      'Only you. Nobody else who uses Bol can see the people you care for, and Bol has no advertising and sells nothing.',
      'If you share a board with a therapist, they can look at that board and its latest weekly report for 90 days. They cannot change anything, and you can stop sharing at any time in Settings.',
      'Share on WhatsApp and Share report pass a short summary of the week (first name, new words, longest sentence, time of day) to WhatsApp or the app you choose, only when you tap them. It reaches a chat only when you press send.',
    ],
  ],
  [
    'When a computer helps',
    [
      'Snap a scene sends the photo to Amazon Rekognition and to Amazon Bedrock (Amazon Nova models, in US Regions) to find things in it, and crops of it to Nova to name them in your language.',
      "The weekly note sends the week's tap counts, the most-tapped words, and their first name and age to Amazon Bedrock. Bedrock does not keep prompts or use them to train models.",
      'If Bol is unsure of a word, that word may be sent to Amazon Translate to check it.',
      'If a card has no recording, its word may be sent to Amazon Polly for a computer voice.',
      'Amazon Rekognition, Amazon Translate and Amazon Polly can keep what they process to improve AWS services unless the account owner turns on an AWS "AI services opt-out policy". The README explains how.',
      'Each of these has a daily limit. The demo never calls any of them.',
    ],
  ],
  [
    'Alexa, only if you turn it on',
    [
      'With the Bol Help skill linked, pressing HELP tells Amazon Alexa to ring your Echo devices.',
      'With a Voice Monkey token added, finished sentences, and the name on a HELP call, are sent to Voice Monkey (a separate company) so your Echo can say them. The token stays on that phone and is removed when you sign out.',
    ],
  ],
  [
    'Deleting',
    [
      'Settings → Delete everything removes every person, board, card, photo, recording, report and share you made, the copy on your phone, and your sign-in. It cannot be undone.',
      'A daily counter used for the limits above holds no names, words or pictures. It is removed within two weeks, or at once when you delete everything.',
    ],
  ],
];

export default function Privacy() {
  return (
    <main className="mx-auto max-w-2xl space-y-6 p-6">
      <Link to="/" className="inline-flex min-h-12 items-center font-semibold underline">
        ← Bol
      </Link>
      <h1 className="text-3xl font-bold">Privacy, in plain words</h1>
      <p className="text-lg text-slate-700">
        Bol is a communication tool for families. It is not therapy and does not diagnose anything.
      </p>
      {sections.map(([title, lines]) => (
        <section key={title} className="space-y-2">
          <h2 className="text-xl font-semibold">{title}</h2>
          <ul className="list-disc space-y-2 pl-6 text-lg text-slate-800">
            {lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
