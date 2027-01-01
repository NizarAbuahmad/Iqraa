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
        ['What time does the shop open?', 'does', 'do'],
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
        ['Do you own this bike?', 'Do you own', 'Are you owning'],
        ['She likes fresh bread.', 'likes', 'is liking'],
        ['We need a new football.', 'need', 'are needing'],
        ['My uncle owns a small shop.', 'owns', 'is owning'],
        ['Our teacher understands the problem.', 'understands', 'is understanding'],
        ['They believe the story is true.', 'believe', 'are believing'],
        ['Does he know the answer?', 'Does he know', 'Is he knowing'],
        ['We know all the rules.', 'know', 'are knowing'],
        ['The girls prefer tea to coffee.', 'prefer', 'are preferring'],
        ['We like apples and bananas.', 'like', 'are liking'],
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
        ['Mum had to drive us to school.', 'had to', 'had'],
        ['Why did you have to leave early?', 'have to', 'had to'],
        ["They didn't have to wait long.", "didn't have to", "didn't had to"],
      ]),
      // more + an adverb ending in -ly. The distractor adds -lier or puts more before the adjective.
      ...items('adverbs-more-ly', 'form', [
        ['It does everything more quickly than before.', 'more quickly', 'quicklier'],
        ['She speaks more clearly now.', 'more clearly', 'more clear'],
        ['He writes more carefully than his sister.', 'more carefully', 'more careful'],
        ['The bus goes more slowly in the rain.', 'more slowly', 'slowlier'],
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
        ['The medicine tastes bitter.', 'bitter', 'bitterly'],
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
  {
    lessonId: L('s2-nccd-u5_l1'),
    statement: "too and not … enough; Present passive — e.g. The sweater is too plain. It's made of leather.",
    items: [
      // too before the adjective; the distractor is too much or enough in that place. Never very or much too (real English accepts them).
      ...items('too-adjective', 'form', [
        ['The sweater is too plain.', 'too', 'too much'],
        ['This hat is too small for me.', 'too', 'enough'],
        ['These shoes are too big for him.', 'too', 'too much'],
        ['The coat is too heavy to wear.', 'too', 'enough'],
        ['My jeans are too tight today.', 'too', 'too much'],
        ['That scarf is too long for the child.', 'too', 'enough'],
        ['The gloves are too thin for winter.', 'too', 'too much'],
        ['This jacket is too expensive for us.', 'too', 'enough'],
      ]),
      // The adjective, then enough (positive, negative, a question, or before to); the distractor puts enough first. The adjectives cannot be read as nouns.
      ...items('adjective-enough', 'form', [
        ["They aren't formal enough.", 'formal enough', 'enough formal'],
        ['He is tall enough to reach it.', 'tall enough', 'enough tall'],
        ['Is this coat warm enough for winter?', 'warm enough', 'enough warm'],
        ["The shoes aren't comfortable enough for school.", 'comfortable enough', 'enough comfortable'],
        ['She is strong enough to carry the bag.', 'strong enough', 'enough strong'],
        ["This table isn't big enough for six people.", 'big enough', 'enough big'],
        ['Is he old enough to drive a car?', 'old enough', 'enough old'],
        ["My brother isn't fast enough to win.", 'fast enough', 'enough fast'],
        ['The sweater is long enough for me.', 'long enough', 'enough long'],
        ["These gloves aren't thick enough for snow.", 'thick enough', 'enough thick'],
        ['Is the soup hot enough for you?', 'hot enough', 'enough hot'],
        ['The dress is smart enough for a party.', 'smart enough', 'enough smart'],
      ]),
      // am, is or are + the past participle. The distractor is the base verb after be, or the wrong be. Never is read or are read (a grammatical passive), and no verb whose base is also its participle.
      ...items('passive-is-are', 'form', [
        ['It is made of leather.', 'is made', 'is make'],
        ['Gloves are used for keeping hands warm.', 'are used', 'is used'],
        ['This sweater is sold in two colours.', 'is sold', 'is sell'],
        ['These boots are sold in many shops.', 'are sold', 'is sold'],
        ['Cotton is grown in warm countries.', 'is grown', 'is grow'],
        ['Many hats are made of straw.', 'are made', 'are make'],
        ['The shirts are washed every week.', 'are washed', 'are wash'],
        ['Her scarves are knitted from soft wool.', 'are knitted', 'is knitted'],
        ['Wool is used for making warm coats.', 'is used', 'are used'],
        ['My jacket is worn in cold weather.', 'is worn', 'is wear'],
        ['Sandals are worn on the beach.', 'are worn', 'is worn'],
        ['These jeans are sewn in a factory.', 'are sewn', 'are sew'],
      ]),
      // The participle + by, against the base verb + by; by stays in both, so the preposition is never the thing swapped.
      ...items('passive-by-agent', 'form', [
        ['These boots are worn by climbers.', 'worn by', 'wear by'],
        ['The hats are made by hand.', 'made by', 'make by'],
        ['The dress is sewn by my aunt.', 'sewn by', 'sew by'],
        ['These shirts are washed by machine.', 'washed by', 'wash by'],
        ['The cake is baked by Mum.', 'baked by', 'bake by'],
        ['This picture is painted by a young girl.', 'painted by', 'paint by'],
        ['The letter is written by my sister.', 'written by', 'write by'],
        ['The shop is owned by a kind man.', 'owned by', 'own by'],
      ]),
    ],
  },
  {
    lessonId: L('s2-nccd-u6_l1'),
    statement: "Indefinite pronouns; should/shouldn't, must/mustn't, need to/don't need to — e.g. Are you going anywhere nice? You mustn't be late to school.",
    items: [
      // A positive sentence with someone, somebody or something: the singular verb is the answer, the plural one the distractor. The some- word is never swapped for an any- word.
      ...items('someone-something-somewhere', 'form', [
        ['Someone is waiting outside.', 'is', 'are'],
        ['Something smells delicious in the kitchen.', 'smells', 'smell'],
        ['Somebody has left a bag here.', 'has', 'have'],
        ['Someone was crying in the hall.', 'was', 'were'],
        ['Something is wrong with the lift.', 'is', 'are'],
        ['Somebody is playing the piano upstairs.', 'is', 'are'],
        ['Something tastes strange in this soup.', 'tastes', 'taste'],
        ['Someone has parked outside our house.', 'has', 'have'],
      ]),
      // A negative sentence with anyone, anybody, anything or anywhere; the distractor is the matching no- word, a double negative.
      ...items('any-no-pronouns', 'form', [
        ["We aren't going anywhere today.", 'anywhere', 'nowhere'],
        ["She doesn't need anything.", 'anything', 'nothing'],
        ["I didn't see anyone at the park.", 'anyone', 'no one'],
        ["He didn't tell anybody about the party.", 'anybody', 'nobody'],
        ["They can't find anything in the box.", 'anything', 'nothing'],
        ["My brother doesn't go anywhere alone.", 'anywhere', 'nowhere'],
        ["We didn't hear anything last night.", 'anything', 'nothing'],
        ["Dad won't tell anyone the secret.", 'anyone', 'no one'],
        ["I haven't met anybody from that school.", 'anybody', 'nobody'],
        ["There isn't anything to eat at home.", 'anything', 'nothing'],
        ['She never talks to anyone in class.', 'anyone', 'no one'],
        ["The children didn't go anywhere after school.", 'anywhere', 'nowhere'],
      ]),
      // should or shouldn't + the base verb. The distractor puts to, -s, -ing or -ed after it.
      ...items('should-shouldnt', 'form', [
        ['You should take some medicine.', 'take', 'to take'],
        ['Should I call an ambulance?', 'call', 'calls'],
        ["He shouldn't eat so much sugar.", 'eat', 'eating'],
        ['We should wash our hands before dinner.', 'wash', 'washed'],
        ["You shouldn't run on the wet floor.", 'run', 'to run'],
        ['She should drink more water every day.', 'drink', 'drinks'],
        ["Children shouldn't play near the road.", 'play', 'playing'],
        ['Should we wear a coat today?', 'wear', 'wearing'],
      ]),
      // must or mustn't + the base verb; need to or don't need to + the base verb. The distractor puts to, -ing or -s where it cannot stand, or drops to after need (with a verb that cannot be a noun). No have to.
      ...items('must-need-to', 'form', [
        ['You must do your homework.', 'do', 'to do'],
        ["You mustn't touch the hot stove.", 'touch', 'to touch'],
        ["They don't need to wait for anyone.", 'need', 'needs'],
        ["You don't need to bring a pen.", 'need to', 'need'],
        ['We must wear a helmet on the bike.', 'wear', 'wearing'],
        ["She doesn't need to carry the bag.", 'need', 'needs'],
        ["Students mustn't run in the corridor.", 'run', 'running'],
        ['Does he need to stay in bed?', 'need', 'needs'],
        ['I must tell my mother the truth.', 'tell', 'tells'],
        ["You don't need to sit here.", 'need to', 'need'],
        ['Drivers must stop at a red light.', 'stop', 'to stop'],
        ["You mustn't tell anyone my secret.", 'tell', 'telling'],
      ]),
    ],
  },
  {
    lessonId: L('s2-nccd-u7_l1'),
    statement: "Present perfect with since and for; Present continuous for future arrangements — e.g. I've lived here for ten years. I'm going to the ice rink tomorrow.",
    items: [
      // since + a point in time or a clause; for + a period. The swap is the distractor. A present perfect only; no ago, weekday, month name or meal.
      ...items('since-for', 'form', [
        ["I've had this costume since I was five.", 'since', 'for'],
        ['They have been friends since they were small.', 'since', 'for'],
        ['She has been tired since last night.', 'since', 'for'],
        ['We have lived in Irbid since last year.', 'since', 'for'],
        ["I haven't seen her since yesterday.", 'since', 'for'],
        ['The baby has been crying since midnight.', 'since', 'for'],
        ['She has lived here for ten years.', 'for', 'since'],
        ['We have waited for two hours.', 'for', 'since'],
        ['He has played the guitar for a long time.', 'for', 'since'],
        ["I haven't eaten for three days.", 'for', 'since'],
        ['They have studied English for many years.', 'for', 'since'],
        ['My uncle has driven this bus for a week.', 'for', 'since'],
      ]),
      // How long + have or has + the subject + the participle. The distractor is statement order, the wrong have or has, or the base verb for the participle. Never did or do.
      ...items('how-long-have', 'form', [
        ['How long have you had that costume?', 'have you had', 'you have had'],
        ['How long has she lived here?', 'has', 'have'],
        ['How long have they been friends?', 'been', 'be'],
        ['How long has he played the guitar?', 'played', 'play'],
        ['How long have we waited here?', 'have we waited', 'we have waited'],
        ['How long has your sister studied English?', 'has', 'have'],
        ['How long have you known your neighbours?', 'known', 'know'],
        ['How long has the baby been crying?', 'has the baby been', 'the baby has been'],
      ]),
      // The present continuous with tomorrow or next …; the distractor is a past simple or a present perfect, which that word rules out. Never on Saturday (a past sentence takes it too) and never a present simple.
      ...items('future-markers', 'meaning', [
        ['We are flying to Aqaba tomorrow.', 'are flying', 'flew'],
        ['I am visiting my granny next week.', 'am visiting', 'visited'],
        ['My cousins are coming to Amman next month.', 'are coming', 'came'],
        ['Dad is driving us to Petra tomorrow.', 'is driving', 'drove'],
        ['My parents are moving to Irbid next summer.', 'are moving', 'have moved'],
        ['Mum is cooking a big meal tomorrow.', 'is cooking', 'has cooked'],
        ['They are taking the train next weekend.', 'are taking', 'took'],
        ['She is starting a new school next year.', 'is starting', 'started'],
      ]),
      // am, is or are + the -ing form + a future time. The distractor is a wrong be (are staying), the be dropped (I going), a bare verb (aren't fly), or do for be in a question.
      ...items('future-continuous-form', 'form', [
        ["I'm going to the ice rink tomorrow.", "I'm going", 'I going'],
        ['Are you meeting your cousin tonight?', 'Are', 'Do'],
        ["We aren't flying to Aqaba next week.", "aren't flying", "aren't fly"],
        ['My sister is staying with us this weekend.', 'is staying', 'are staying'],
        ['They are visiting Petra next month.', 'are visiting', 'is visiting'],
        ['Is Dad driving us to school tomorrow?', 'Is', 'Are'],
        ["She's taking a test on Saturday.", "She's taking", 'She are taking'],
        ['We are having a party tonight.', 'are having', 'is having'],
        ["He isn't coming to the match tomorrow.", "isn't coming", "isn't come"],
        ['Am I seeing the doctor tomorrow?', 'Am', 'Is'],
        ["I'm meeting my friends this evening.", "I'm meeting", "I'm meet"],
        ['The boys are playing football on Friday.', 'are playing', 'is playing'],
      ]),
    ],
  },
  {
    lessonId: L('s2-nccd-u8_l1'),
    statement: 'may, might, could, can\'t, must; First conditional — e.g. It may be a bird. If you touch a snake, it will bite you.',
    items: [
      // may, might or could + the base verb. The distractor puts to or -s after it, or a conjugated be.
      ...items('may-might-could', 'form', [
        ['It may be a bird.', 'be', 'to be'],
        ['It might rain this afternoon.', 'rain', 'rains'],
        ['That could be my uncle.', 'be', 'is'],
        ['She may come to the party.', 'come', 'comes'],
        ['They might be at the zoo.', 'be', 'are'],
        ['It could be a fox.', 'be', 'to be'],
        ['We may go to Aqaba next week.', 'go', 'to go'],
        ['The bird might fly away soon.', 'fly', 'flies'],
      ]),
      // A clue, then so, then must or can't + be: the clue forces one and rules out the other. Only must and can't are offered.
      ...items('must-cant-deduction', 'meaning', [
        ['He is always first, so he must be clever.', 'must', "can't"],
        ['She is shivering, so she must be cold.', 'must', "can't"],
        ['The lights are on, so Dad must be home.', 'must', "can't"],
        ['It has feathers, so it must be a bird.', 'must', "can't"],
        ['There is smoke, so there must be a fire.', 'must', "can't"],
        ['He won every race, so he must be fast.', 'must', "can't"],
        ["He's in Aqaba, so he can't be in Amman.", "can't", 'must'],
        ["It's a cat, so it can't be a dog.", "can't", 'must'],
        ["The baby is tiny, so he can't be old.", "can't", 'must'],
        ["It is hot today, so it can't be freezing.", "can't", 'must'],
        ["The box is empty, so it can't be full.", "can't", 'must'],
        ["The water is boiling, so it can't be cold.", "can't", 'must'],
      ]),
      // if + the present simple. The distractor is -s with you, an -ing form, an agreement error or will after if.
      ...items('if-clause', 'form', [
        ['If you touch a snake, it will bite you.', 'touch', 'touches'],
        ['If the weather is nice, we will play outside.', 'is', 'will be'],
        ['If you water the plant, it will grow.', 'water', 'watering'],
        ['If my brother comes late, Mum will be angry.', 'comes', 'coming'],
        ['If you feed the birds, they will come.', 'feed', 'feeds'],
        ['If it gets cold, the animals will sleep.', 'gets', 'getting'],
      ]),
      // will or won't + the base verb in the result clause. The distractor keeps will or won't and spoils the verb. Never a present simple, never would.
      ...items('will-clause', 'form', [
        ['If it rains, we will stay at home.', 'will stay', 'will stays'],
        ["If you give it water, it won't get thirsty.", "won't get", "won't gets"],
        ['If you shout, the bird will fly away.', 'will fly', 'will to fly'],
        ['If we leave now, we will catch the bus.', 'will catch', 'will catches'],
        ["If it's sunny, we won't wear coats.", "won't wear", "won't wears"],
        ['If you pull its tail, it will scratch.', 'will scratch', 'will scratching'],
        ['If the rain stops, we will go out.', 'will go', 'will goes'],
        ["If we hurry, we won't miss the bus.", "won't miss", "won't misses"],
      ]),
      // If you don't …, and questions with if. The distractor is doesn't with you, will happens, or a question in statement order.
      ...items('if-negatives-questions', 'form', [
        ["If you don't feed it, it will die.", "don't feed", "doesn't feed"],
        ['What will happen if you touch it?', 'will happen', 'will happens'],
        ["If we don't hurry, we will be late.", "don't hurry", "doesn't hurry"],
        ['What will we do if it snows?', 'will we do', 'we will do'],
        ["If the dog doesn't drink, it will get ill.", "doesn't drink", "don't drink"],
        ['Who will help us if we get lost?', 'will help', 'will helps'],
      ]),
    ],
  },
];
