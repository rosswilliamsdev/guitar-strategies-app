/** Invented people and lesson content for prisma/seed-demo.ts */
import type {
  CurriculumCategory,
  Instrument,
  LibraryCategory,
  RecommendationCategory,
} from "@prisma/client";

interface WeeklyTime {
  /** Days from today */
  day: number;
  time: string;
  duration: 30 | 60;
  /** Whether today's lesson was logged after it ended */
  loggedToday?: boolean;
}

interface DemoStudent extends WeeklyTime {
  name: string;
  email: string;
  instrument?: string;
  parentEmail?: string;
}

/** For the student that `npm run seed` creates */
export const SARAH_SLOT: WeeklyTime = { day: 2, time: "16:00", duration: 60 };

const person = (
  name: string,
  email: string,
  day: number,
  time: string,
  duration: 30 | 60,
  extra: Partial<DemoStudent> = {},
): DemoStudent => ({
  name,
  email: `demo.${email}@example.com`,
  day,
  time,
  duration,
  ...extra,
});

export const STUDENTS: DemoStudent[] = [
  person("Maya Okafor", "maya", 0, "09:30", 30, { loggedToday: true }),
  person("Theo Lindqvist", "theo", 0, "10:30", 60, { loggedToday: true }),
  person("Priya Raman", "priya", 0, "15:30", 30, {
    parentEmail: "demo.priya.parent@example.com",
  }),
  person(
    "Alexandria Konstantinopoulos-Fitzwilliam",
    "alexandria.konstantinopoulos.fitzwilliam",
    0,
    "16:00",
    60,
    { instrument: "classical guitar" },
  ),
  person("Jonah Whitfield", "jonah", 0, "17:30", 30, { instrument: "bass" }),
  person("Camila Duarte", "camila", 0, "19:00", 60),
  person("Wei-Lin Tsai", "weilin", 1, "15:00", 30, { instrument: "ukulele" }),
  person("Oliver Grantham", "oliver", 1, "16:30", 60),
  person("Noor Haddadi", "noor", 3, "09:00", 30),
  person(
    "Bartholomew Featherstonehaugh-Montgomery III",
    "bartholomew",
    3,
    "15:30",
    60,
  ),
  person("Elena Petrovic", "elena", 4, "18:00", 30),
  person("Sam Reyes-Holloway", "sam", 5, "10:00", 60, {
    parentEmail: "demo.sam.parent@example.com",
  }),
];

export const GOALS = [
  "Play three songs start to finish at the family reunion in the summer.",
  "Get comfortable improvising over a twelve-bar blues in any key, build a repertoire of ten songs that hold up without a backing track, and eventually join a band that plays out once a month.",
  "Pass the grade 4 exam.",
  "Write and record an EP at home.",
];

export const NOTES = [
  "<p>Worked on <strong>barre chord changes</strong> between F and Bm. Much cleaner than last week, but the B string still mutes when the thumb creeps up.</p>",
  "<p>First pass through the verse. Rhythm is solid. Next time: the bridge, and singing over the picking pattern.</p>",
  "<ul><li>Pentatonic box 1 and 2 at 80 bpm</li><li>Connected the boxes with a slide on the G string</li><li>Improvised over a slow blues in A</li></ul>",
  "<p>Short lesson, arrived late. Reviewed the chord melody and set a practice plan for the holidays.</p>",
  "<p>Great session. Nailed the solo at full tempo twice in a row. Started looking at vibrato: slow, even and from the wrist.</p>",
  "<p>Ear training: major against minor thirds. Got 8 out of 10. Then transcribed the first four bars together.</p>",
];

export const LONG_NOTES = `<h3>What we covered</h3>
<p>We started with ten minutes of review on the Travis picking pattern. Your thumb is now steady enough that the bass line holds together on its own, so we added the pinch on beat one and the syncopated melody notes on the "and" of two and three. At 72 bpm this is relaxed and even. At 84 the thumb begins to follow the fingers, so please stay at 72 for now.</p>
<h3>Song: verse and pre-chorus</h3>
<ul>
<li>Verse: C, G/B, Am, F with one bar each. Keep the first finger down between C and Am so that the change is only two fingers.</li>
<li>Pre-chorus: the quick change from Dm7 to G7sus4 is the hardest moment in the song. Practice it alone, four clicks on each chord, then two, then one.</li>
<li>Leave the bridge for now. We'll take it apart next week once the pre-chorus is automatic.</li>
</ul>
<h3>Technique</h3>
<p>Watch the angle of your left wrist on the F shape. When it bends past straight you squeeze harder to compensate, and that's where the soreness at the base of the thumb comes from. Drop the elbow slightly and let the weight of the arm do the work instead of the hand.</p>
<h3>Practice for this week</h3>
<ol>
<li>Five minutes: thumb alone on C, G and Am at 72 bpm.</li>
<li>Five minutes: full pattern on one chord, then change every two bars.</li>
<li>Ten minutes: verse and pre-chorus, slowly, without stopping for mistakes.</li>
<li>Record one take on your phone at the end of the week and bring it along.</li>
</ol>
<p>Really good progress. A month ago this pattern was falling apart after two bars.</p>`;

export const CURRICULUMS: {
  title: string;
  description: string;
  /** From 0 to 1 */
  sarahsProgress: number;
  sections: {
    title: string;
    category: CurriculumCategory;
    items: string[];
  }[];
}[] = [
  {
    title: "First Year Foundations",
    description: "The chords, rhythms and habits everything else is built on.",
    sarahsProgress: 1,
    sections: [
      {
        title: "Open chords",
        category: "CHORDS",
        items: ["E, A and D", "G, C and F (small)", "Am, Em and Dm"],
      },
      {
        title: "Rhythm",
        category: "RHYTHM",
        items: ["Steady down strums at 80 bpm", "Down-up eighth notes"],
      },
    ],
  },
  {
    title: "Fingerstyle Essentials",
    description:
      "Independent thumb, clean melody notes and three complete arrangements, in an order that lets each piece prepare your hands for the next one.",
    sarahsProgress: 0.45,
    sections: [
      {
        title: "Right hand",
        category: "FINGERSTYLE",
        items: [
          "Alternating thumb on C, G and Am",
          "Pinch on beat one",
          "Syncopated melody over a steady bass",
          "Muting the bass with the palm",
        ],
      },
      {
        title: "Arrangements",
        category: "SONGS",
        items: [
          "Folk song in C",
          "Waltz in A minor",
          "Ballad with a moving bass line",
        ],
      },
      {
        title: "Ear and theory",
        category: "EAR_TRAINING",
        items: ["Hear the I, IV and V", "Name the chord tones you are playing"],
      },
    ],
  },
  {
    title: "Blues Improvisation: Connecting All Five Pentatonic Positions",
    description: "From box one to the whole neck.",
    sarahsProgress: 0,
    sections: [
      {
        title: "Positions",
        category: "SCALES",
        items: ["Box 1", "Box 2", "Box 3", "Box 4", "Box 5"],
      },
      {
        title: "Phrasing",
        category: "LEAD_GUITAR",
        items: ["Call and response", "Bends in tune", "Slow vibrato"],
      },
    ],
  },
];

export const CHECKLISTS = [
  {
    title: "Songs for the winter recital",
    byTeacher: true,
    done: 2,
    items: [
      "Memorize the verse",
      "Clean pre-chorus change at 84 bpm",
      "Bridge, hands separately",
      "Play the whole song for a friend",
      "Practice standing up with a strap",
    ],
  },
  {
    title: "Daily warm-up",
    byTeacher: false,
    done: 3,
    items: ["Spider exercise", "Chromatic scale", "Finger stretches"],
  },
  {
    title: "Songs I want to learn before my sister's wedding in the spring",
    byTeacher: false,
    done: 0,
    items: ["Pick the song", "Find the right key", "Learn the chords"],
  },
];

interface DemoFile {
  title: string;
  description?: string;
  category: LibraryCategory;
  instrument?: Instrument;
  type?: string;
}

/** An empty folder path is the top level */
export const LIBRARY: { folder: string[]; files: DemoFile[] }[] = [
  {
    folder: [],
    files: [
      {
        title: "Practice Journal Template",
        description: "Print one for each week",
        category: "OTHER",
      },
      { title: "Fretboard Note Map", category: "THEORY" },
      {
        title:
          "Welcome Pack - How Lessons Work, What to Bring and How to Practice Between Lessons",
        category: "OTHER",
      },
    ],
  },
  {
    folder: ["Songs"],
    files: [{ title: "Chord Songbook Index", category: "CHORD_CHARTS" }],
  },
  {
    folder: ["Songs", "Blues"],
    files: [
      { title: "Slow Blues in A", category: "TABLATURE" },
      { title: "Shuffle Rhythm Study", category: "TABLATURE" },
    ],
  },
  {
    folder: ["Songs", "Blues", "Backing Tracks"],
    files: [
      { title: "Slow Blues in A - 60 bpm", category: "OTHER", type: "mp3" },
      { title: "Shuffle in E - 110 bpm", category: "OTHER", type: "mp3" },
    ],
  },
  {
    folder: ["Songs", "Fingerstyle"],
    files: [
      { title: "Folk Song in C", category: "TABLATURE" },
      { title: "Waltz in A Minor", category: "SHEET_MUSIC" },
      { title: "Ballad with Moving Bass", category: "SHEET_MUSIC" },
    ],
  },
  {
    folder: ["Exercises"],
    files: [
      { title: "Spider Exercise", category: "EXERCISES" },
      { title: "Alternate Picking Ladder", category: "EXERCISES" },
      { title: "Etude No. 1", category: "ETUDES" },
      { title: "Bass Finger Permutations", category: "EXERCISES", instrument: "BASS" },
      { title: "Ukulele Strum Patterns", category: "EXERCISES", instrument: "UKULELE" },
    ],
  },
  {
    folder: ["Theory"],
    files: [
      { title: "Circle of Fifths", category: "THEORY" },
      { title: "Major Scale in Five Positions", category: "SCALES" },
    ],
  },
  {
    folder: ["Theory", "Worksheets for Intermediate and Advanced Students"],
    files: [{ title: "Name That Interval", category: "THEORY" }],
  },
  { folder: ["Recital 2027"], files: [] },
];

interface DemoRecommendation {
  title: string;
  description: string;
  category: RecommendationCategory;
  priority: 1 | 2 | 3 | 4 | 5;
  price?: string;
  link?: string;
}

/** Invented products, with links that lead nowhere real */
export const RECOMMENDATIONS: DemoRecommendation[] = [
  {
    title: "Northfield Clip-On Tuner",
    description:
      "Bright screen, quick to respond and hard to break. Tune before every practice session, even if it sounded fine yesterday.",
    category: "GEAR",
    priority: 5,
    price: "$14.99",
    link: "https://shop.example.com/clip-on-tuner",
  },
  {
    title: "The Patient Guitarist: Technique, Tone and Reading for the First Two Years",
    description:
      "The book we work from in lessons. Get the spiral-bound edition if you can, because it stays open on a music stand. Start with chapters one to three and skip the section on alternate tunings until we reach it together. The audio examples are worth downloading: play along at the slow speed first, and only move up when you can get through the whole line twice without stopping.",
    category: "BOOKS",
    priority: 5,
    price: "$24.95",
    link: "https://books.example.com/patient-guitarist",
  },
  {
    title: "Steady: Metronome and Practice Log",
    description:
      "Free metronome that also records what you practiced. The tempo trainer raises the speed for you every few bars.",
    category: "APPS",
    priority: 4,
    price: "Free",
    link: "https://apps.example.com/steady",
  },
  {
    title: "Light Gauge Phosphor Bronze Strings (3 pack)",
    description: "Easier on the fingers. Change them every two or three months.",
    category: "GEAR",
    priority: 3,
    price: "$18 to $22",
    link: "https://shop.example.com/strings",
  },
  {
    title: "Fingerstyle Foundations",
    description:
      "Eight short video lessons that follow the same order as our checklist. Good for weeks when we don't meet.",
    category: "ONLINE_COURSES",
    priority: 2,
    price: "$49",
    link: "https://learn.example.com/fingerstyle",
  },
  {
    title: "A folding music stand",
    description:
      "Any brand is fine. Having the page at eye level fixes most posture problems.",
    category: "OTHER",
    priority: 1,
  },
];
