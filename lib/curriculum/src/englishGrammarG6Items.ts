/**
 * Grade 6 grammar items for the English corner: the authored lessons, one per unit, whose book statement is the unit's
 * grammar line in the Pupil's Book (spec: docs/superpowers/specs/2026-12-25-english-corner-grammar-g6-design.md). Every
 * item is a whole sentence with its correct answer and a distractor, written by us and checked by a teacher on the
 * printed form; nothing here is pictured.
 *
 * The rule for a distractor: it is `form` (ungrammatical in standard English: the wrong -s or auxiliary, `to` or -ing
 * after a modal, a comparative built the wrong way, a relative word that cannot stand there, the wrong be-form or word
 * order, a Continuous of a state verb, an adverb after a sense verb, `yet` or `just` where only the other fits) or
 * `meaning` (grammatical, but excluded by a word in the sentence itself: a habit word or a now word that decides Simple
 * against Continuous). Never a form that could fit, and `meaning` only in the sub-topics the test pins as `meaning`.
 * Every sentence is nine words or fewer, so Build always takes it whole. No names: a pronoun, a family word (`Mum`, `Dad`)
 * or a Jordanian place. `statement` is the book's own Scope and sequence line for the unit (read back by a test, which
 * checks every grammar point and example against the book's text).
 *
 * Imports only types from the engine: `englishGrammar.ts` imports `englishGrammarG6.ts`, which imports this file.
 */
import type { GrammarItem } from './englishGrammar.ts';

type Row = [text: string, answer: string, distractor: string];
const items = (topic: string, kind: GrammarItem['kind'], rows: Row[]): GrammarItem[] =>
  rows.map(([text, answer, distractor]) => ({ topic, kind, text, answer, distractor }));

const L = (s: string) => `kbl-g6-eng-${s}`;

export const G6_ITEM_LESSONS: { lessonId: string; statement: string; items: GrammarItem[] }[] = [
  {
    lessonId: L('s1-nccd-u1_l1'),
    statement: "Present simple and Present continuous; State verbs — e.g. I play volleyball after school. I'm sitting straight now. He prefers doing photography.",
    items: [
      // A habit word (every, usually, often, on Saturdays) asks for the Simple; the adverbs open the sentence so the distractor stays word-order-correct; Look!, Listen!, right now or at the moment ask for the Continuous.
      ...items('habit-vs-now-markers', 'meaning', [
        ['She plays volleyball every day.', 'plays', 'is playing'],
        ['Usually, my brother cycles to school.', 'cycles', 'is cycling'],
        ['Often, we visit our grandparents.', 'visit', 'are visiting'],
        ['Dad drinks tea every evening.', 'drinks', 'is drinking'],
        ['They swim in the sea on Saturdays.', 'swim', 'are swimming'],
        ['He cleans his room every morning.', 'cleans', 'is cleaning'],
        ['Look! The boy is riding his bike.', 'is riding', 'rides'],
        ['Listen! The girls are singing a song.', 'are singing', 'sing'],
        ['My sister is cooking dinner right now.', 'is cooking', 'cooks'],
        ['Mum is talking on the phone at the moment.', 'is talking', 'talks'],
        ['Look! Dad is washing the car.', 'is washing', 'washes'],
        ['The children are playing outside right now.', 'are playing', 'play'],
      ]),
      // Do or Does + subject + the base verb; doesn't or don't + the base verb. The distractor spoils the auxiliary or the verb.
      ...items('present-simple-questions-negatives', 'form', [
        ['Do you play volleyball after school?', 'Do', 'Does'],
        ['Does she go to the museum on Fridays?', 'Does', 'Do'],
        ["He doesn't play chess at home.", "doesn't play", "doesn't plays"],
        ["We don't walk to school.", "don't", "doesn't"],
        ['What time does the class start?', 'does', 'do'],
        ["My cousin doesn't live in Amman.", "doesn't live", "doesn't lives"],
        ['Do they eat lunch at school?', 'Do', 'Does'],
        ["My brother doesn't drive a bus.", "doesn't", "don't"],
      ]),
      // am, is or are + the -ing form. The distractor drops be, uses the wrong be, or leaves the verb bare.
      ...items('present-continuous', 'form', [
        ['I am sitting straight now.', 'am sitting', 'sitting'],
        ['She is not writing a diary.', 'is not writing', 'is not write'],
        ['They are playing in the garden.', 'are playing', 'is playing'],
        ['The children are making a model.', 'are making', 'are make'],
        ['He is drawing a picture of a horse.', 'is drawing', 'drawing'],
        ['Are you listening to the teacher?', 'Are you listening', 'Is you listening'],
        ["We aren't watching a film.", "aren't watching", "isn't watching"],
        ['My brother is learning to swim.', 'is learning', 'are learning'],
      ]),
      // The verb is one that is not used in the Continuous in standard English: the Simple is the answer, the progressive the distractor.
      ...items('state-verbs', 'form', [
        ['I know this game.', 'know', 'am knowing'],
        ['He prefers doing photography.', 'prefers', 'is preferring'],
        ['Do you want some water?', 'Do you want', 'Are you wanting'],
        ['She likes her new school.', 'likes', 'is liking'],
        ['We need a new football.', 'need', 'are needing'],
        ['My uncle owns a small shop.', 'owns', 'is owning'],
        ['Our teacher understands the problem.', 'understands', 'is understanding'],
        ['They believe the story is true.', 'believe', 'are believing'],
        ['Does he know the answer?', 'Does he know', 'Is he knowing'],
        ['She wants a bigger bag.', 'wants', 'is wanting'],
        ['The girls prefer tea to coffee.', 'prefer', 'are preferring'],
        ['We like our new teacher.', 'like', 'are liking'],
      ]),
    ],
  },
  {
    lessonId: L('s1-nccd-u2_l1'),
    statement: "could/couldn't, had to/didn't have to; Comparative adverbs — e.g. We could write. We had to use a pen. It takes photos better.",
    items: [
      // could or couldn't + the base verb. The distractor puts to, -s, -ed or -ing after it.
      ...items('could-couldnt', 'form', [
        ['We could write letters.', 'write', 'to write'],
        ['Could you send a message?', 'send', 'sends'],
        ["She couldn't find her phone.", 'find', 'found'],
        ['They could play games on it.', 'play', 'playing'],
        ["I couldn't open the file.", 'open', 'opened'],
        ['My brother could ride a bike at four.', 'ride', 'to ride'],
        ["We couldn't hear the teacher.", 'hear', 'hearing'],
        ['Could they take photos with that camera?', 'take', 'takes'],
      ]),
      // had to + the base verb; didn't have to and Did ... have to. The distractor drops to or puts the past after didn't.
      ...items('had-to', 'form', [
        ['We had to use a pen.', 'had to', 'had'],
        ['She had to wait for the bus.', 'had to', 'had'],
        ["He didn't have to write a letter.", 'have to', 'had to'],
        ['Did you have to clean the room?', 'have to', 'had to'],
        ['They had to walk to school.', 'had to', 'had'],
        ["She didn't have to carry the bag.", "didn't have to", "didn't has to"],
        ['The students had to finish their work.', 'had to', 'had'],
        ["We didn't have to bring a pen.", 'have to', 'has to'],
        ['Did he have to stay at home?', 'have to', 'had to'],
        ['Mum had to work late last night.', 'had to', 'had'],
        ['Why did you have to leave early?', 'have to', 'had to'],
        ["They didn't have to wait long.", "didn't have to", "didn't had to"],
      ]),
      // more + an adverb ending in -ly. The distractor adds -lier or puts more before the adjective.
      ...items('adverbs-more-ly', 'form', [
        ['It does everything more quickly than before.', 'more quickly', 'quicklier'],
        ['She speaks more clearly now.', 'more clearly', 'more clear'],
        ['He writes more carefully than his sister.', 'more carefully', 'more careful'],
        ['The bus drives more slowly in the rain.', 'more slowly', 'slowlier'],
        ['Please talk more politely to your sister.', 'more politely', 'more polite'],
        ['He solves problems more easily now.', 'more easily', 'more easy'],
        ['Try to walk more quietly in the library.', 'more quietly', 'quietlier'],
        ['She waits more patiently than her brother.', 'more patiently', 'more patient'],
      ]),
      // The short and the irregular comparative adverbs (faster, harder, better, worse, earlier, later); the distractor builds one with more or -er by mistake.
      ...items('short-and-irregular-adverbs', 'form', [
        ['He runs faster than his brother.', 'faster', 'more fast'],
        ['She sings better than me.', 'better', 'gooder'],
        ['My sister works harder than I do.', 'harder', 'more hard'],
        ['Our team played worse yesterday.', 'worse', 'worser'],
        ['We got up earlier than usual.', 'earlier', 'more early'],
        ['The bus arrived later than the train.', 'later', 'more late'],
        ['This car goes faster than that one.', 'faster', 'more fast'],
        ['He draws worse than his brother.', 'worse', 'badder'],
        ['The students study harder before exams.', 'harder', 'more hard'],
        ['I wake up earlier on school days.', 'earlier', 'more early'],
        ['Mum drives better than Dad.', 'better', 'gooder'],
        ['We finished later than the others.', 'later', 'more late'],
      ]),
    ],
  },
  {
    lessonId: L('s1-nccd-u3_l1'),
    statement: 'Relative pronouns; Past continuous — e.g. A stadium is a place where you can watch sports matches. What was she doing when it started to rain?',
    items: [
      // who follows a person; the distractor is where or when, which cannot stand for a person.
      ...items('who', 'form', [
        ['He is the doctor who helped me.', 'who', 'where'],
        ['The woman who lives next door is kind.', 'who', 'where'],
        ['I know the boy who won the race.', 'who', 'when'],
        ['She is the teacher who teaches us English.', 'who', 'where'],
        ['My uncle is the man who fixed our car.', 'who', 'when'],
      ]),
      // where follows a place; the distractor is who or when.
      ...items('where', 'form', [
        ['A stadium is a place where we watch sports.', 'where', 'who'],
        ['This is the shop where I buy bread.', 'where', 'who'],
        ['Amman is the city where my family lives.', 'where', 'when'],
        ['The library is a place where students read.', 'where', 'who'],
        ['That is the park where we play football.', 'where', 'who'],
      ]),
      // that or which follows a thing; the distractor is who or where.
      ...items('that-which', 'form', [
        ['Where is the book that you want?', 'that', 'who'],
        ['This is the bag which I bought yesterday.', 'which', 'who'],
        ['The song that she sings is old.', 'that', 'who'],
        ['The pictures which hang in the hall are old.', 'which', 'where'],
        ['He lost the pen that I gave him.', 'that', 'who'],
      ]),
      // when follows a time noun (the time, the day, the year); the distractor is who.
      ...items('when', 'form', [
        ['I remember the time when you came.', 'when', 'who'],
        ['Friday is the day when we visit our grandparents.', 'when', 'who'],
        ['Summer is the time when we go swimming.', 'when', 'who'],
        ['There was a day when it snowed in Amman.', 'when', 'who'],
        ['Do you know the year when he was born?', 'when', 'who'],
      ]),
      // was or were + the -ing form. The distractor is the wrong be, or no be at all.
      ...items('past-continuous-form', 'form', [
        ['She was reading when it started to rain.', 'was reading', 'were reading'],
        ['I was sleeping when the bell rang.', 'was sleeping', 'were sleeping'],
        ['They were playing football in the park.', 'were playing', 'playing'],
        ['He was cooking dinner at six.', 'was cooking', 'were cooking'],
        ['We were walking home when it rained.', 'were walking', 'was walking'],
        ['The baby was crying all night.', 'was crying', 'crying'],
        ['My sister was talking on the phone.', 'was talking', 'were talking'],
        ['You were singing in the garden.', 'were singing', 'was singing'],
        ['Dad was driving to work.', 'was driving', 'driving'],
        ['The students were listening carefully.', 'were listening', 'was listening'],
      ]),
      // Was or Were + subject + -ing; wh-word + was or were + subject + -ing; wasn't and weren't. The distractor is the wrong agreement or the statement order.
      ...items('past-continuous-questions-negatives', 'form', [
        ['What was she doing when it rained?', 'was she doing', 'she was doing'],
        ['Were you sleeping at ten?', 'Were', 'Was'],
        ['Where were they going yesterday?', 'were they going', 'they were going'],
        ["She wasn't listening to the teacher.", "wasn't", "weren't"],
        ["We weren't watching TV at eight.", "weren't", "wasn't"],
        ['Was he playing chess at home?', 'Was', 'Were'],
        ['Why was the baby crying?', 'was the baby crying', 'the baby was crying'],
        ["They weren't working in the garden.", "weren't", "wasn't"],
        ['Who were you talking to?', 'were you talking', 'you were talking'],
        ["I wasn't sleeping when you called.", "wasn't", "weren't"],
      ]),
    ],
  },
  {
    lessonId: L('s1-nccd-u4_l1'),
    statement: "Present perfect with already, just and yet; Sense verbs — e.g. I've just swept the floor. It smells delicious.",
    items: [
      // have or has + the past participle. The distractor is the wrong auxiliary, or the base verb for the participle.
      ...items('have-has-participle', 'form', [
        ['She has cleared the table.', 'has', 'have'],
        ['We have swept the floor.', 'swept', 'sweep'],
        ['They have finished their homework.', 'have', 'has'],
        ['He has washed the car.', 'washed', 'wash'],
        ['I have cleaned my room.', 'cleaned', 'clean'],
        ['My mother has cooked lunch.', 'has', 'have'],
        ['The boys have broken a window.', 'broken', 'break'],
        ['Has she tidied her bedroom?', 'Has', 'Have'],
      ]),
      // already and just sit in a positive sentence and yet in a negative or a question; the only pairs are already/yet, just/yet and yet/just.
      ...items('already-just-yet', 'form', [
        ["I've already eaten lunch.", 'already', 'yet'],
        ['She has already finished her homework.', 'already', 'yet'],
        ['The bus has already left.', 'already', 'yet'],
        ["We've already cleaned the kitchen.", 'already', 'yet'],
        ["I've just swept the floor.", 'just', 'yet'],
        ['Dad has just come home.', 'just', 'yet'],
        ['They have just arrived at school.', 'just', 'yet'],
        ['Mum has just made some tea.', 'just', 'yet'],
        ["She hasn't cleared the table yet.", 'yet', 'just'],
        ['Have you finished your homework yet?', 'yet', 'just'],
        ["We haven't eaten dinner yet.", 'yet', 'just'],
        ['Has the bus come yet?', 'yet', 'just'],
      ]),
      // smell, taste, feel, look or sound + an adjective; the distractor is the -ly adverb. Never good or well, never an intensifier.
      ...items('sense-verbs-adjective', 'form', [
        ['It smells delicious.', 'delicious', 'deliciously'],
        ['The lemon tastes sour.', 'sour', 'sourly'],
        ['This blanket feels warm.', 'warm', 'warmly'],
        ['The soup tastes spicy.', 'spicy', 'spicily'],
        ['The towel feels soft.', 'soft', 'softly'],
        ['The kitchen smells clean.', 'clean', 'cleanly'],
        ['Your idea sounds interesting.', 'interesting', 'interestingly'],
        ['The cloth feels smooth.', 'smooth', 'smoothly'],
        ['The room looks tidy.', 'tidy', 'tidily'],
        ['The fish smells fresh.', 'fresh', 'freshly'],
        ['The water feels cold.', 'cold', 'coldly'],
        ['The sky looks cloudy.', 'cloudy', 'cloudily'],
      ]),
      // What does it taste, smell or feel like? and It tastes like ...; the distractor is do for does, an -s after does, or alike for like. Never of or as.
      ...items('taste-like', 'form', [
        ['What does it taste like?', 'does', 'do'],
        ['What does the soup smell like?', 'smell', 'smells'],
        ['It tastes like fresh lemon.', 'like', 'alike'],
        ['It smells like fresh bread.', 'like', 'alike'],
        ['What does this fruit taste like?', 'taste', 'tastes'],
        ['What does the water feel like?', 'does', 'do'],
        ['It feels like soft cotton.', 'like', 'alike'],
        ['What do the sweets taste like?', 'do', 'does'],
      ]),
    ],
  },
];
