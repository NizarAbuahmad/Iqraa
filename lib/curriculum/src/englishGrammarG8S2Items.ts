/**
 * Grade 8 grammar items for the English corner: the authored Semester 2 lessons whose book statement is a grammar topic
 * (spec: docs/superpowers/specs/2027-01-01-english-corner-grammar-g8-s2-design.md). Every item is a whole sentence with
 * its correct answer and a distractor, written by us and checked by a teacher on the printed form; nothing here is pictured.
 *
 * The rule for a distractor: it is `form` (ungrammatical in standard English: a short adjective with `more`, a long one with
 * `-er`, `too many` before an uncountable noun, `enough of` before a noun or `enough` before an adjective, a doubled comparative, and
 * in the later lessons the wrong be-form, a spoiled verb after a modal, an adjective for an adverb, a past simple for a
 * participle) or `meaning` (grammatical, but excluded by a word in the sentence itself: a future marker that rules out the
 * past, a reason clause that decides `mustn't` against `don't have to`, a finished-past marker that rules out the Present
 * Perfect). Never a form that could fit, and `meaning` only in the sub-topics the test pins as `meaning`.
 * Every sentence is nine words or fewer, so Build always takes it whole. No names: a pronoun, a family word (`Mum`, `Dad`)
 * or a Jordanian place. `statement` is the book's own «I can» line for the lesson id (its `objectives[0]`, read back by a test).
 *
 * Imports only types from the engine: `englishGrammar.ts` imports `englishGrammarG8.ts`, which imports this file.
 */
import type { GrammarItem } from './englishGrammar.ts';

type Row = [text: string, answer: string, distractor: string];
const items = (topic: string, kind: GrammarItem['kind'], rows: Row[]): GrammarItem[] =>
  rows.map(([text, answer, distractor]) => ({ topic, kind, text, answer, distractor }));

const L = (s: string) => `kbl-g8-eng-s2-nccd-${s}`;

export const G8S2_ITEM_LESSONS: { lessonId: string; statement: string; items: GrammarItem[] }[] = [
  {
    lessonId: L('u6_l1'),
    statement: 'I can use comparative and superlative adjectives to talk about people and objects.',
    items: [
      // Build: the degree word must have nowhere else to go. A superlative row has no relative clause after its noun («the best swimmer I know» also builds
      // as «the swimmer I best know»), no second determiner after its noun («the best book in the library» also builds as «the book in the best library»)
      // and no This/That subject with a noun after the superlative («That road is the longest in town» for «That is the longest road in town»), so the
      // noun-after-superlative rows open with «It is» / «It was». A `more` row has no noun at all, only pronouns («It is more interesting than his»):
      // with a noun, the adjective moves to it and `more` is left alone («Her interesting story is more than his»). No row says «more than ever»
      // («It was boring more than ever» also builds).
      // A one-syllable adjective takes -er (with than) or -est (with the); the distractor puts more or most before it. No adjective
      // that also takes more (clever, quiet, simple, happy), and none whose more-form reads as a noun («more light»).
      ...items('short-er-est', 'form', [
        ['This room is colder than mine.', 'colder', 'more cold'],
        ['She is the tallest girl in class.', 'tallest', 'most tall'],
        ['My cousin is younger than me.', 'younger', 'more young'],
        ['Tea is cheaper than juice.', 'cheaper', 'more cheap'],
        ['She is the fastest runner at school.', 'fastest', 'most fast'],
        ['Our house is bigger than theirs.', 'bigger', 'more big'],
        ['It is the longest road in town.', 'longest', 'most long'],
        ['My grandfather is the oldest in our family.', 'oldest', 'most old'],
        ['A mouse is smaller than a cat.', 'smaller', 'more small'],
        ['The door is wider than the window.', 'wider', 'more wide'],
        ['Aqaba is hotter than Amman in summer.', 'hotter', 'more hot'],
        ['He is the strongest boy here.', 'strongest', 'most strong'],
        ['It is the deepest pool here.', 'deepest', 'most deep'],
        ['My pencil is the shortest of all.', 'shortest', 'most short'],
      ]),
      // A long adjective takes more (with than) or most (with the); the distractor adds -er or -est to the whole adjective.
      ...items('more-most', 'form', [
        ['It is more interesting than his.', 'more interesting', 'interestinger'],
        ['It is the most expensive shop in town.', 'most expensive', 'expensivest'],
        ['Hers is more beautiful than mine.', 'more beautiful', 'beautifuler'],
        ['It is the most dangerous street in Irbid.', 'most dangerous', 'dangerousest'],
        ['It is more comfortable than hers.', 'more comfortable', 'comfortabler'],
        ['The last question was the most difficult.', 'most difficult', 'difficultest'],
        ['That is more important than ours.', 'more important', 'importanter'],
        ['Football is the most popular sport.', 'most popular', 'popularest'],
        ['It is more delicious than yours.', 'more delicious', 'deliciouser'],
        ['It was the most exciting match ever.', 'most exciting', 'excitingest'],
        ['It was more boring than theirs.', 'more boring', 'boringer'],
        ['Petra is the most beautiful place of all.', 'most beautiful', 'beautifulest'],
        ['These are more expensive than those.', 'more expensive', 'expensiver'],
        ['It is the most crowded beach in Aqaba.', 'most crowded', 'crowdedest'],
      ]),
      // good and bad have their own forms: better, best, worse, worst. The distractor doubles the comparison or builds it on good.
      // Not badder or baddest (slang uses them), not farther or further, not more good or more bad (some sentences accept them).
      ...items('irregular', 'form', [
        ['My new bike is better than hers.', 'better', 'gooder'],
        ['Her English is better than mine.', 'better', 'more better'],
        ['Fresh juice is better than soda.', 'better', 'gooder'],
        ['She is the best swimmer in Amman.', 'best', 'goodest'],
        ['It is the best book in class.', 'best', 'most best'],
        ['He is the best cook at home.', 'best', 'goodest'],
        ['His handwriting is worse than yours.', 'worse', 'worser'],
        ['My cold is worse than it was.', 'worse', 'more worse'],
        ['The noise is worse than the heat.', 'worse', 'worser'],
        ['It is the worst film here.', 'worst', 'most worst'],
        ['It was the worst meal in Aqaba.', 'worst', 'most worst'],
        ['It was the worst song of all.', 'worst', 'most worst'],
      ]),
    ],
  },
  {
    lessonId: L('u6_l4'),
    statement: 'I can use too and (not) enough to talk about the quantity of something.',
    items: [
      // too much goes with an uncountable noun and too many with a plural one, and the noun follows at once; the distractor is the other.
      // Build: every row is a question («Is there too much homework?», «Were there too many tests?»), a «There's too much …» contraction or an imperative
      // («Don't eat too much salt.», «Please don't add too much sugar.»), and the noun ends the sentence. With a subject before it, `too` can move to just after
      // the subject and mean «also» («We too have many books in this bag» has the same first and last word as «We have too many books in this bag»), and that
      // is also true of a spelled-out «There is/are/was/were too …» («There too were many tests this week»); a time or place phrase after the noun lets `too`
      // hop behind it («many cars too in the city»); see the Build-order guard for Units 6 and 7 in the test.
      ...items('too-much-many', 'form', [
        ["There's too much noise.", 'too much', 'too many'],
        ['Were there too many tests?', 'too many', 'too much'],
        ['Is there too much homework?', 'too much', 'too many'],
        ["Don't eat too many sweets.", 'too many', 'too much'],
        ['Was there too much rain?', 'too much', 'too many'],
        ['Are there too many cars?', 'too many', 'too much'],
        ["Don't eat too much salt.", 'too much', 'too many'],
        ["Aren't there too many mistakes?", 'too many', 'too much'],
        ["There's too much pollution.", 'too much', 'too many'],
        ["Please don't take too many books.", 'too many', 'too much'],
        ['Is there too much traffic?', 'too much', 'too many'],
        ["Don't buy too many shoes.", 'too many', 'too much'],
        ["Please don't add too much sugar.", 'too much', 'too many'],
        ["Please don't invite too many guests.", 'too many', 'too much'],
      ]),
      // enough goes directly before its noun, in a positive, a negative or a question; the distractor is «enough of» and the same
      // bare noun, which English does not say (it needs «enough of the…»). Never «had enough of», and never with time, room, money,
      // space, reason or courage, where «time enough» and the like are set phrases.
      ...items('enough-noun', 'form', [
        ['We have enough chairs for everyone.', 'enough chairs', 'enough of chairs'],
        ["There isn't enough water in the bottle.", 'enough water', 'enough of water'],
        ['Do we have enough food for lunch?', 'enough food', 'enough of food'],
        ['She has enough pencils for the class.', 'enough pencils', 'enough of pencils'],
        ["We don't have enough eggs for a cake.", 'enough eggs', 'enough of eggs'],
        ['Is there enough rice for all of us?', 'enough rice', 'enough of rice'],
        ["There aren't enough seats on the bus.", 'enough seats', 'enough of seats'],
        ['Mum bought enough bread for the week.', 'enough bread', 'enough of bread'],
        ['Do you have enough paper for the test?', 'enough paper', 'enough of paper'],
        ['The team has enough players to start.', 'enough players', 'enough of players'],
        ['There were enough cups for the guests.', 'enough cups', 'enough of cups'],
        ["We haven't got enough milk for breakfast.", 'enough milk', 'enough of milk'],
        ['Are there enough plates for the party?', 'enough plates', 'enough of plates'],
        ["He didn't bring enough pens for everyone.", 'enough pens', 'enough of pens'],
      ]),
      // Six rows: enough comes after the adjective (tall enough), the distractor puts it before. Six rows: too comes before the
      // adjective, the distractor is too much. The adjective always follows a form of be («is tall enough», «It's too hot»), so it
      // cannot be read as an adverb (run fast enough). Never very or much too. Build: an «adjective enough» row has a pronoun subject (She, It, They), because with a
      // noun subject the adjective can move in front of it («The strong boy is enough to lift it»), and nothing after «enough» is a noun phrase
      // (the adjective moves into it: «This is enough for my big books»). A «too» row has no adjective before its subject («My small coat is too old now»)
      // and its be is a contraction (It's, I'm, They're, The tea's): after a spelled-out be, `too` can move in front of it and mean «also»
      // («The box too is heavy to lift»), and a contraction is one tile with the subject, so `too` cannot.
      ...items('too-enough-adjective', 'form', [
        ['She is tall enough to ride.', 'tall enough', 'enough tall'],
        ['He is old enough to go alone.', 'old enough', 'enough old'],
        ['It is warm enough to swim.', 'warm enough', 'enough warm'],
        ['It is big enough for us.', 'big enough', 'enough big'],
        ['They are strong enough to lift it.', 'strong enough', 'enough strong'],
        ['You are fast enough to win.', 'fast enough', 'enough fast'],
        ["It's too heavy to lift.", 'too heavy', 'too much heavy'],
        ["The tea's too hot to drink.", 'too hot', 'too much hot'],
        ["They're too small to wear.", 'too small', 'too much small'],
        ["I'm too tired to play football.", 'too tired', 'too much tired'],
        ["That's too difficult to read.", 'too difficult', 'too much difficult'],
        ["The soup's too salty to eat.", 'too salty', 'too much salty'],
      ]),
    ],
  },
  {
    lessonId: L('u7_l1'),
    statement: 'I can use going to to talk about future intentions and plans.',
    items: [
      // am, is, are, isn't or aren't + going to + a verb, with the subject deciding the be. The distractor is the be that does not agree
      // (the three tokens stay together). Always a verb after going to, never a place (going to school); never will and never gonna.
      ...items('be-going-to', 'form', [
        ['I am going to make a card for Dad.', 'am going to', 'is going to'],
        ['She is going to paint her room blue.', 'is going to', 'are going to'],
        ['We are going to watch a film tonight.', 'are going to', 'am going to'],
        ["My brother isn't going to join the school choir.", "isn't going to", "aren't going to"],
        ["The boys aren't going to swim today.", "aren't going to", "isn't going to"],
        ['You are going to enjoy this song.', 'are going to', 'am going to'],
        ['It is going to be a long day.', 'is going to', 'are going to'],
        ['Dad is going to fix the bike after lunch.', 'is going to', 'are going to'],
        ['My cousins are going to stay with us.', 'are going to', 'am going to'],
        ["The teacher isn't going to give us homework.", "isn't going to", "aren't going to"],
        ['I am going to borrow a library book.', 'am going to', 'are going to'],
        ['They are going to repair the old bridge.', 'are going to', 'am going to'],
        ['Mum is going to bake bread this morning.', 'is going to', 'are going to'],
        ["Our neighbours aren't going to sell their house.", "aren't going to", "isn't going to"],
      ]),
      // The answer is the bare verb right after going to; the distractor spoils that same verb: -s, -ing, -ed, an irregular past, or a
      // second to. The word after going to is a verb, never a place, and none of the -ing twins makes a noun («going to cooking class»).
      // Nor is it a verb that is also an adjective or a noun modifier when a determiner follows («going to tidy his shop» also builds as «going to
      // his tidy shop», «climb that hill» as «that hill climb»): so no tidy, clean, open, knit, cut, love, climb, swim… before a/the/his/that.
      ...items('going-to-verb', 'form', [
        ['My aunt is going to knit socks.', 'knit', 'knits'],
        ['They are going to cross that river on Friday.', 'cross', 'to cross'],
        ['He is going to carry the boxes after school.', 'carry', 'carried'],
        ['We are going to sing for Mum.', 'sing', 'sang'],
        ['I am going to write a long letter.', 'write', 'wrote'],
        ['My uncle is going to sweep his shop.', 'sweep', 'sweeps'],
        ['The children are going to draw a map.', 'draw', 'drawing'],
        ['Our teacher is going to read us a story.', 'read', 'reading'],
        ['We are going to decorate the classroom.', 'decorate', 'decorated'],
        ['I am going to take a photo of Petra.', 'take', 'took'],
        ['The girls are going to hang a poster.', 'hang', 'to hang'],
        ['It is going to get cold tonight.', 'get', 'gets'],
      ]),
      // A yes/no question (Am, Is or Are first) or a negative (isn't, aren't, am not). The distractor is Do or Does (don't or doesn't) with
      // going to, which English does not say, or a be that does not agree with the subject.
      ...items('questions-negatives', 'form', [
        ['Are you going to bring a gift?', 'Are', 'Do'],
        ['Is she going to invite her friends?', 'Is', 'Are'],
        ['Am I going to see you on Friday?', 'Am', 'Is'],
        ['Are they going to mow the grass?', 'Are', 'Do'],
        ['Is your brother going to help us?', 'Is', 'Does'],
        ['Are we going to have a test today?', 'Are', 'Do'],
        ['Is Dad going to ask the teacher?', 'Is', 'Does'],
        ["My sister isn't going to lend me her pen.", "isn't", "doesn't"],
        ["We aren't going to wait for him.", "aren't", "don't"],
        ["He isn't going to eat his soup.", "isn't", "doesn't"],
        ["The bank isn't going to open today.", "isn't", "doesn't"],
        ["The pupils aren't going to tell anyone.", "aren't", "don't"],
        ["They aren't going to leave early.", "aren't", "don't"],
        ["It isn't going to snow in Aqaba.", "isn't", "doesn't"],
      ]),
    ],
  },
  {
    lessonId: L('u7_l4'),
    statement: 'I can use the Present Continuous to talk about future plans and arrangements.',
    items: [
      // am, is or are + an -ing verb + a future time. The distractor is the be that does not agree, or the right be with the bare verb
      // (am bake). Never a bare present simple («I meet Dad tomorrow» is English for an arrangement), and never a missing be.
      // Build: no place phrase in any row of the lesson («are swimming at the club» also builds as «are at the swimming club»), no «for» phrase («baking a cake for Dad» also builds as «baking Dad a cake»; «leaving for Irbid» as «leaving Irbid for»), and no «you» with another noun phrase.
      ...items('form', 'form', [
        ['I am baking a cake tonight.', 'am baking', 'am bake'],
        ['She is joining the chess club next week.', 'is joining', 'are joining'],
        ['My friends are decorating the classroom tomorrow.', 'are decorating', 'am decorating'],
        ["We are celebrating my aunt's birthday on Friday.", 'are celebrating', 'am celebrating'],
        ['He is building a shed this weekend.', 'is building', 'is build'],
        ['They are collecting old books next month.', 'are collecting', 'are collect'],
        ['The teacher is inviting our parents tomorrow.', 'is inviting', 'are inviting'],
        ['We are practising the play this afternoon.', 'are practising', 'are practise'],
        ['My uncle is repairing our car on Thursday.', 'is repairing', 'are repairing'],
        ['I am returning the keys tomorrow.', 'am returning', 'am return'],
        ['The twins are swimming tonight.', 'are swimming', 'is swimming'],
        ['We are growing beans next month.', 'are growing', 'are grow'],
        ['Dad is watering the garden this evening.', 'is watering', 'are watering'],
        ['My sister is learning to sail next summer.', 'is learning', 'is learn'],
      ]),
      // Am, Is or Are first, or isn't, aren't, am not, with an -ing verb and a future time. The distractor is Do or Does (don't or
      // doesn't) with an -ing verb, or a be that does not agree with the subject.
      ...items('questions-negatives', 'form', [
        ['Are you reading aloud tomorrow?', 'Are', 'Do'],
        ['Is she bringing her camera tomorrow?', 'Is', 'Does'],
        ['Are they packing their bags tomorrow?', 'Are', 'Do'],
        ['Is your sister driving us tomorrow?', 'Is', 'Are'],
        ['Am I meeting the headteacher next week?', 'Am', 'Is'],
        ['Are we wearing sports clothes next week?', 'Are', 'Do'],
        ["My parents aren't working on Friday.", "aren't", "don't"],
        ["She isn't dancing tomorrow.", "isn't", "doesn't"],
        ['I am not cooking dinner tonight.', 'am not', "don't"],
        ["The shops aren't opening until next week.", "aren't", "don't"],
        ["Dad isn't shopping this weekend.", "isn't", "doesn't"],
        ["They aren't playing chess this afternoon.", "aren't", "don't"],
      ]),
      // tomorrow or next week, month, year, summer, Friday, weekend rules out a past simple or a present perfect of the same verb, so the
      // Present Continuous is the only one that fits. The marker is a free adverbial after the verb phrase, never after an event noun
      // («a quiz tomorrow», «the concert next month» can be read as a noun phrase, and then the past twin is natural). Never «on Saturday» (a past sentence takes it too), never a present simple.
      ...items('future-marker', 'meaning', [
        ['The students are visiting the museum next week.', 'are visiting', 'visited'],
        ['Dad is buying a new phone next month.', 'is buying', 'bought'],
        ['We are seeing the nurse tomorrow.', 'are seeing', 'saw'],
        ['I am painting the fence next weekend.', 'am painting', 'have painted'],
        ['Our teacher is joining us tomorrow.', 'is joining', 'joined'],
        ['She is writing to her pen friend next week.', 'is writing', 'has written'],
        ['We are making pizza tomorrow.', 'are making', 'made'],
        ['My brother is cleaning our garage next summer.', 'is cleaning', 'cleaned'],
        ['Mum is leaving next week.', 'is leaving', 'left'],
        ['Our guests are arriving next weekend.', 'are arriving', 'have arrived'],
        ['The girls are camping next weekend.', 'are camping', 'camped'],
        ['We are singing to the children next month.', 'are singing', 'have sung'],
        ['Our neighbour is fixing his roof tomorrow.', 'is fixing', 'fixed'],
        ['I am eating with my grandparents tomorrow.', 'am eating', 'have eaten'],
      ]),
    ],
  },
  {
    lessonId: L('u8_l1'),
    statement: "I can use will/won't to make predictions about the future.",
    items: [
      // will + the bare verb. The answer is will AND the verb (never the modal alone: swapping or dropping will can give another grammatical
      // sentence); the twin keeps will and spoils the same verb: -s, -ing, -ed, an irregular past or a second to. Never would, going to,
      // 'll or a present simple as the distractor, and never a past that is also another word (saw, left, drove, fell). The rows are
      // predictions (weather, results, what a person says will happen); one is first-conditional style («If you practise, you will improve»;
      // the if clause is the present simple, the answer is in the result clause). «Dad» is in at most two of the 26 statement rows.
      ...items('will-form', 'form', [
        ['Dark clouds mean it will rain soon.', 'will rain', 'will rains'],
        ['Dad says the team will win the final.', 'will win', 'will wins'],
        ['Mum says the bus will arrive soon.', 'will arrive', 'will to arrive'],
        ['Next year, the twins will learn to swim.', 'will learn', 'will learned'],
        ['Our school will open a library.', 'will open', 'will opening'],
        ['The shops will close at noon today.', 'will close', 'will closes'],
        ['If you practise, you will improve.', 'will improve', 'will improving'],
        ['The snow will block the road.', 'will block', 'will blocked'],
        ['She will take the test next week.', 'will take', 'will took'],
        ['The sun will dry the clothes.', 'will dry', 'will to dry'],
        ['My cousins will visit us soon.', 'will visit', 'will visits'],
        ['Mum thinks she will pass the test.', 'will pass', 'will passes'],
        ['The girls will sing at the party.', 'will sing', 'will sang'],
        ['It will be sunny on Saturday.', 'will be', 'will being'],
      ]),
      // won't + the bare verb, in a prediction or after an if clause; the twin keeps won't and spoils the same verb.
      ...items('wont', 'form', [
        ["It won't be cold tonight.", "won't be", "won't being"],
        ["If it rains, we won't play outside.", "won't play", "won't plays"],
        ["I think Dad won't come home late.", "won't come", "won't came"],
        ["The bridge won't hold trucks.", "won't hold", "won't holds"],
        ["The seeds won't grow in winter.", "won't grow", "won't grew"],
        ["My brother won't forget his keys.", "won't forget", "won't forgets"],
        ["The museum won't open on Friday.", "won't open", "won't to open"],
        ["She won't finish the book today.", "won't finish", "won't finishing"],
        ["The snow won't last long.", "won't last", "won't lasts"],
        ["The heater won't work today.", "won't work", "won't works"],
        ["Our guests won't stay for dinner.", "won't stay", "won't stayed"],
        ["The water won't freeze in Aqaba.", "won't freeze", "won't freezing"],
      ]),
      // A question with will (yes/no or a wh-word). The answer is the verb after the subject, never Will or will: dropping or swapping the
      // modal may give another grammatical question («Do you wear…?»). The twin keeps will and its word order and spoils the verb with -s,
      // -ed, an irregular past or a second to; never -ing («Will you coming?» is not standard English, though it is heard).
      ...items('will-questions', 'form', [
        ['Will it snow in Amman tonight?', 'snow', 'to snow'],
        ['What will you do next year?', 'do', 'does'],
        ['Where will the class meet tomorrow?', 'meet', 'met'],
        ['Will your sister join us?', 'join', 'joined'],
        ['When will the bell ring?', 'ring', 'rings'],
        ['Who will bring the drinks tomorrow?', 'bring', 'to bring'],
        ['Will you wear your new shoes tomorrow?', 'wear', 'wore'],
        ['How will we travel to Aqaba?', 'travel', 'travelled'],
        ['Will the film start at nine?', 'start', 'started'],
        ['What will Mum make for lunch?', 'make', 'made'],
        ['Will they paint the fence on Sunday?', 'paint', 'to paint'],
        ['Which class will use the hall?', 'use', 'uses'],
        ['Will we see the castle soon?', 'see', 'sees'],
        ['Why will the visitors leave at noon?', 'leave', 'leaves'],
      ]),
    ],
  },
  {
    lessonId: L('u8_l3'),
    statement: 'I can use adverbs to talk about the way we do things.',
    items: [
      // An -ly adverb of manner against its adjective. Not hardly, lately, nearly, friendly or early, and not an adjective that is said as
      // an adverb in casual speech (drive slow, speak quiet, do it quick). Twelve rows put the adverb right BEFORE its verb («The boys
      // noisily moved…»), where no adjective can stand; two put it last, after the verb and its object, with an adjective («patient»,
      // «graceful») that is not standard English there. «careful», «neat» and «polite» are said as adverbs in casual speech, so they only
      // ever stand before the verb. No state adjective (happy, angry, hungry) after the verb: «left angry» is a grammatical depictive.
      // Build takes one order: after a pre-verb adverb the sentence is the verb and its object, with no phrase that could move («ran
      // noisily down the stairs» would be a second valid order with the same first and last word). The same holds for every row of u8_l1 and
      // u8_l3: a premodifier (adjective, possessive, noun modifier, and «fast» or «well» used as one) must not be able to move to another noun
      // phrase («The tall firefighter bravely climbed the ladder», «My tidy cousin has a bedroom», «The fast river flows after rain»), so a row
      // with a modifier has one determiner-led noun phrase at most, and «fast» ends its sentence.
      // Three more ways to get a second order are also out: a place or day name used without a preposition or beside an adjective («My Aqaba
      // cousins will visit soon», «a night in quiet Aqaba»), two noun phrases with different determiners around the verb («Will the sister
      // join your club?»), and a bare mass noun after the verb that can turn into a noun modifier of the subject («The bread shop won't sell today»).
      ...items('ly-forms', 'form', [
        ['He politely thanked the bus driver.', 'politely', 'polite'],
        ['She explains the rules patiently.', 'patiently', 'patient'],
        ['The driver carefully crossed the bridge.', 'carefully', 'careful'],
        ['The firefighter bravely climbed the ladder.', 'bravely', 'brave'],
        ['Mum cleverly fixed the old radio.', 'cleverly', 'clever'],
        ['Our neighbour generously shared his fruit.', 'generously', 'generous'],
        ['The dancer moved her arms gracefully.', 'gracefully', 'graceful'],
        ['The scouts cheerfully sang a song.', 'cheerfully', 'cheerful'],
        ['The kittens happily chased a ball.', 'happily', 'happy'],
        ['The boys noisily moved the chairs.', 'noisily', 'noisy'],
        ['The puppy hungrily ate its dinner.', 'hungrily', 'hungry'],
        ['The girl sleepily rubbed her eyes.', 'sleepily', 'sleepy'],
        ['The students eagerly opened their books.', 'eagerly', 'eager'],
        ['I neatly folded my clothes.', 'neatly', 'neat'],
      ]),
      // Eight well/good and six fast/fastly. No hard (its twin hardly is a real word) and no early (its twin earlily is listed in a dictionary).
      // «good» for «well» and «fastly» for «fast» are rejected in standard English but not non-words: good is heard as an adverb in casual
      // speech and fastly is listed as non-standard, so the form says these rows are a teacher's call. «well» stands only in the most
      // robust frames (very well, so well, how well, as well as), never after do/does/did/be, and never with a linking verb.
      ...items('irregular-adverbs', 'form', [
        ['Her brother swims very well.', 'well', 'good'],
        ['How well do you know this song?', 'well', 'good'],
        ['Our neighbour cooks as well as Mum.', 'well', 'good'],
        ['The twins sing so well together.', 'well', 'good'],
        ['How well can your brother swim?', 'well', 'good'],
        ['My sister sews as well as my aunt.', 'well', 'good'],
        ['My cousin paints very well.', 'well', 'good'],
        ['The students answered so well today.', 'well', 'good'],
        ['The train goes very fast.', 'fast', 'fastly'],
        ["Please don't drive so fast.", 'fast', 'fastly'],
        ['My brother talks too fast.', 'fast', 'fastly'],
        ['Horses can run fast.', 'fast', 'fastly'],
        ['Why do you walk so fast?', 'fast', 'fastly'],
        ['The river flows fast.', 'fast', 'fastly'],
      ]),
      // The adjective, right after a/an (before its noun) or a be form; the twin is its -ly adverb. Never after look, feel or taste, where the
      // adverb is also said. What follows the adjective is only the end of the sentence, its own complement (about, of) or its noun: a phrase
      // of time or place («was calmly near…», «was easily for everyone», «is safely at home») can stand after be + adverb, so none follows.
      ...items('adjective-or-adverb', 'form', [
        ['The final exam was easy.', 'easy', 'easily'],
        ['It was a quiet night.', 'quiet', 'quietly'],
        ['The film was sad.', 'sad', 'sadly'],
        ['Last night the sea was calm.', 'calm', 'calmly'],
        ['He was nervous about the show.', 'nervous', 'nervously'],
        ['She was proud of her new bike.', 'proud', 'proudly'],
        ['We have a lazy cat at home.', 'lazy', 'lazily'],
        ['Her bedroom is tidy.', 'tidy', 'tidily'],
        ['He is an honest man.', 'honest', 'honestly'],
        ['This is a safe road.', 'safe', 'safely'],
        ['The music was loud.', 'loud', 'loudly'],
        ['She is a serious student.', 'serious', 'seriously'],
      ]),
    ],
  },
  {
    lessonId: L('u9_l1'),
    statement: "I can use must, mustn't, have to, don't have to to talk about necessity.",
    items: [
      // must or mustn't + the bare verb. The answer is the verb right after the modal, never must itself (and never must against have to, which
      // are interchangeable for a positive obligation); the twin keeps the modal and spoils the same verb: to + verb, -s, -ing, -ed or an irregular
      // past. Six rows with must and six with mustn't. Never needn't, should or had to, and no past that is also another word (saw, left, drove).
      ...items('must-forms', 'form', [
        ['Visitors must sign the book.', 'sign', 'signs'],
        ['The driver must stop at the gate.', 'stop', 'stopping'],
        ['Every team must pick a captain.', 'pick', 'to pick'],
        ['I must return this library book.', 'return', 'to return'],
        ['We must win this match.', 'win', 'wins'],
        ['The chef must taste the soup.', 'taste', 'tasted'],
        ["Fans mustn't block the exit.", 'block', 'blocking'],
        ["Cyclists mustn't ride on the pavement.", 'ride', 'rode'],
        ["Pupils mustn't chew gum in class.", 'chew', 'chewed'],
        ["You mustn't write on the desks.", 'write', 'to write'],
        ["They mustn't miss the bus.", 'miss', 'missing'],
        ["I mustn't lose this ticket.", 'lose', 'loses'],
      ]),
      // have to, has to, don't have to, doesn't have to, Do/Does … have to. No must anywhere, and never had to. Three rows set have against has,
      // three set Do against Does, three set don't against doesn't (each agreeing with its subject, never a collective noun), and five keep the
      // agreement and spoil the verb after have to or has to (-s, -ing, -ed; one row has has to). The answer is the agreement or the verb, never must against have to.
      ...items('have-to-forms', 'form', [
        ['My sister has to tidy her room.', 'has', 'have'],
        ['The twins have to share a desk.', 'have', 'has'],
        ['We have to feed the chickens.', 'feed', 'feeding'],
        ['They have to climb the stairs.', 'climb', 'climbed'],
        ['Our teacher has to mark the tests.', 'mark', 'marks'],
        ['Does Dad have to drive us?', 'Does', 'Do'],
        ['Do we have to bring our books?', 'Do', 'Does'],
        ['Do the girls have to carry the chairs?', 'Do', 'Does'],
        ["My aunt doesn't have to open the shop.", "doesn't", "don't"],
        ["We don't have to draw a map.", "don't", "doesn't"],
        ["My cousin doesn't have to take a taxi.", "doesn't", "don't"],
        ['I have to water the plants.', 'water', 'waters'],
        ['Our neighbour has to catch a train.', 'has', 'have'],
        ['You have to press the button.', 'press', 'pressed'],
      ]),
      // A reason clause, then «, so», then mustn't or don't have to + a verb. Seven of each. For mustn't the reason gives a plain cause for care
      // (the paint hasn't dried, the baby sleeps, the oven is on, ice covers the floor, the dog bites, glass breaks, fire burns); for don't have to
      // it says the job is free, optional, done or provided (free, drives me, optional, open, ended, included, reserved). The twin is the other
      // one, grammatical but not what the reason says. The reason never ends in «be + adjective» that can take «so» («is so wet, you mustn't»
      // is a second Build order), has no time or place word (a «today» or «here» can make the twin natural) and no modal, and none of the
      // verbs that mustn't makes an ordinary request out of (worry, hurry, wait, stop). The subject takes both answers (you, we, I, they, a plural).
      ...items('mustnt-vs-dont-have-to', 'meaning', [
        ["The paint hasn't dried, so you mustn't touch it.", "mustn't", "don't have to"],
        ["Entry is free, so we don't have to pay.", "don't have to", "mustn't"],
        ['The baby sleeps, so we mustn\'t slam doors.', "mustn't", "don't have to"],
        ["Mum drives me, so I don't have to walk.", "don't have to", "mustn't"],
        ['The oven is on, so children mustn\'t open it.', "mustn't", "don't have to"],
        ["Choir is optional, so you don't have to sing.", "don't have to", "mustn't"],
        ['Ice covers the floor, so you mustn\'t run.', "mustn't", "don't have to"],
        ["The door's open, so you don't have to knock.", "don't have to", "mustn't"],
        ["The dog bites, so people mustn't tease it.", "mustn't", "don't have to"],
        ["Exams ended, so I don't have to study.", "don't have to", "mustn't"],
        ["Glass breaks, so you mustn't drop it.", "mustn't", "don't have to"],
        ["Breakfast is included, so they don't have to cook.", "don't have to", "mustn't"],
        ["Fire burns, so we mustn't play with it.", "mustn't", "don't have to"],
        ["Our table's reserved, so we don't have to queue.", "don't have to", "mustn't"],
      ]),
    ],
  },
  {
    lessonId: L('u9_l4'),
    statement: 'I can use should and shouldn\'t to give an opinion or advice.',
    items: [
      // should + the bare verb. The answer is the verb, never should (swapping or dropping should gives another grammatical sentence); the
      // twin keeps should and spoils the same verb: to + verb, -s, -ing, -ed or an irregular past. Never must, have to, ought or need, and
      // never a past that is also another word (saw, left). Every row of the lesson has its own verb.
      ...items('should-form', 'form', [
        ['Students should listen to the teacher.', 'listen', 'listens'],
        ['We should reuse old jars.', 'reuse', 'reused'],
        ['She should ask her coach for help.', 'ask', 'to ask'],
        ['You should brush your teeth after lunch.', 'brush', 'brushing'],
        ['Pupils should arrive on time.', 'arrive', 'arrived'],
        ['My sister should see the dentist.', 'see', 'sees'],
        ['He should wear warm clothes.', 'wear', 'wore'],
        ['I should call my grandmother.', 'call', 'to call'],
        ['They should close the windows.', 'close', 'closes'],
        ['Our team should share the ball.', 'share', 'sharing'],
        ['You should take a break.', 'take', 'taking'],
        ['Everyone should help at home.', 'help', 'helps'],
        ['My cousin should join a club.', 'join', 'to join'],
        ['We should grow more plants.', 'grow', 'grew'],
      ]),
      // shouldn't + the bare verb, spoiled the same ways.
      ...items('shouldnt', 'form', [
        ["We shouldn't shout at our friends.", 'shout', 'shouting'],
        ["Farmers shouldn't waste water.", 'waste', 'wastes'],
        ["Children shouldn't skip breakfast.", 'skip', 'skipped'],
        ["He shouldn't cheat in games.", 'cheat', 'cheats'],
        ["They shouldn't throw rubbish on the ground.", 'throw', 'threw'],
        ["You shouldn't copy your friend's answers.", 'copy', 'to copy'],
        ["I shouldn't buy so many toys.", 'buy', 'bought'],
        ["She shouldn't carry heavy bags.", 'carry', 'carries'],
        ["We shouldn't leave litter in the park.", 'leave', 'leaving'],
        ["Players shouldn't argue with the referee.", 'argue', 'argued'],
        ["You shouldn't forget your keys.", 'forget', 'to forget'],
        ["My brother shouldn't talk while eating.", 'talk', 'talks'],
      ]),
      // Nine questions with Should + subject + verb and five with a wh-word + should + subject + verb. The answer is the verb after the subject,
      // never Should: replacing Should by Do gives another grammatical question («Do I bring a present?»). The twin keeps should and the word order
      // and spoils the verb with -s, -ed, an irregular past or to; never -ing («Should you coming?» is not standard English, though it is heard).
      ...items('should-questions', 'form', [
        ['Should I bring a present?', 'bring', 'brought'],
        ['Should we wait for the others?', 'wait', 'waited'],
        ['Should she tell her teacher?', 'tell', 'tells'],
        ['Should they start the game?', 'start', 'to start'],
        ['Should he finish his report?', 'finish', 'finished'],
        ['Should I pack a sandwich?', 'pack', 'to pack'],
        ['Should we invite our neighbours?', 'invite', 'invites'],
        ['Should Mum choose a card?', 'choose', 'chose'],
        ['Should you use a dictionary?', 'use', 'used'],
        ['What should we cook for dinner?', 'cook', 'cooks'],
        ['Where should they meet?', 'meet', 'met'],
        ['When should the class go home?', 'go', 'went'],
        ['How should he learn new words?', 'learn', 'learned'],
        ['Which book should she read?', 'read', 'reads'],
      ]),
    ],
  },
  {
    lessonId: L('u10_l1'),
    statement: 'I can use the Present Perfect to talk about experiences.',
    items: [
      // have or has + the participle. Eight rows set have against has (four each, the subject a pronoun, a family word, a singular noun or a plural; never a
      // collective noun, where both are heard); six keep the agreement and set a regular participle against its base verb (collected / collect). The base verb
      // is never the participle (no put, cut, read) and never doubles its consonant. Every participle is regular here: the irregular ones have their own sub-topic.
      // The participle is never followed by a, an, the, a possessive or a demonstrative (has a knitted scarf reads as an adjective and gives a second Build order):
      // what follows it is a bare plural or uncountable noun, a preposition, a pronoun, a gerund, an adverb, a place name or nothing.
      ...items('have-has-participle', 'form', [
        ['I have climbed mountains.', 'have', 'has'],
        ['My cousin has visited Petra.', 'has', 'have'],
        ['The children have planted trees.', 'have', 'has'],
        ['Our teacher has lived abroad.', 'has', 'have'],
        ['Tourists have tasted olives.', 'have', 'has'],
        ['My grandmother has knitted scarves.', 'has', 'have'],
        ['They have explored caves.', 'have', 'has'],
        ['The nurse has helped patients.', 'has', 'have'],
        ['She has collected stamps.', 'collected', 'collect'],
        ['Mum has invited guests.', 'invited', 'invite'],
        ['You have carried buckets.', 'carried', 'carry'],
        ['The boys have borrowed tools.', 'borrowed', 'borrow'],
        ['My uncle has mended nets.', 'mended', 'mend'],
        ['We have tried mansaf.', 'tried', 'try'],
      ]),
      // An irregular participle against its own past simple («have saw»), only the pairs of the guard's map, each verb once, each an experience. Never got, forgot,
      // drank, sang, swam, began (the second form is heard for the third), and never spoken or broken (spoke and broke were once participles). No collective
      // subject, and the participle is never followed by a, an, the or a possessive (see above).
      ...items('irregular-participles', 'form', [
        ['We have seen falcons.', 'seen', 'saw'],
        ['My parents have been to the zoo.', 'been', 'was'],
        ['My brother has eaten falafel.', 'eaten', 'ate'],
        ['The students have gone sailing in Aqaba.', 'gone', 'went'],
        ['My friends have done yoga.', 'done', 'did'],
        ['Our librarian has written poems.', 'written', 'wrote'],
        ['The twins have taken photos.', 'taken', 'took'],
        ['Our neighbours have flown in a helicopter.', 'flown', 'flew'],
        ['The farmer has driven tractors.', 'driven', 'drove'],
        ['He has given me flowers.', 'given', 'gave'],
        ['The pupils have chosen books.', 'chosen', 'chose'],
        ['My sisters have drawn maps.', 'drawn', 'drew'],
        ['The goalkeeper has thrown balls.', 'thrown', 'threw'],
        ['The actor has worn costumes.', 'worn', 'wore'],
      ]),
      // ever in a question (Have/Has + subject + ever + participle: the only place it has) and never in a statement, always after a contracted auxiliary
      // (I've never, She's never) because «have never» can also be written «never have». The twin keeps ever or never and spoils the agreement (three
      // questions), a regular participle (two questions and five statements) or an irregular one (two questions). Never ever for never or never for ever:
      // «Have you never …?» is English too. The participle is never followed by a, an, the or a possessive.
      ...items('ever-never-form', 'form', [
        ['Has she ever ridden horses?', 'Has', 'Have'],
        ['Have the girls ever camped in the desert?', 'Have', 'Has'],
        ['Has it ever snowed in Irbid?', 'Has', 'Have'],
        ['Have they ever baked cakes?', 'baked', 'bake'],
        ['Has he ever fallen off a ladder?', 'fallen', 'fell'],
        ['Have you ever grown tomatoes?', 'grown', 'grew'],
        ['Have you ever picked grapes?', 'picked', 'pick'],
        ["I've never painted portraits.", 'painted', 'paint'],
        ["We've never rowed boats.", 'rowed', 'row'],
        ["They've never watched films.", 'watched', 'watch'],
        ["She's never whistled tunes.", 'whistled', 'whistle'],
        ["He's never skated on ice.", 'skated', 'skate'],
      ]),
    ],
  },
  {
    lessonId: L('u10_l3'),
    statement: 'I can use the Present Perfect to talk about past events that are important now.',
    items: [
      // already, just and yet, only as already/yet (5), just/yet (5) and yet/just (4). already comes right after the participle and ends the sentence, with no object
      // between them (a noun there, «has my clothes folded already», gives a second Build order); just stands after a contracted auxiliary (We've just landed) and
      // the participle ends the sentence, so just has one place («just has landed» and «has just landed» are both English, and so is «has landed just in time»);
      // yet ends a negative or a question. The twin puts yet in a positive statement or just at the end of a negative or a question. Never hasn't … already or
      // Have you already …? (both are English) and never already or just with a past simple.
      ...items('already-just-yet', 'form', [
        ['The bell has rung already.', 'already', 'yet'],
        ['The ferry has sailed already.', 'already', 'yet'],
        ['My aunt has phoned already.', 'already', 'yet'],
        ['The sun has risen already.', 'already', 'yet'],
        ['The postman has come already.', 'already', 'yet'],
        ["It's just stopped.", 'just', 'yet'],
        ["We've just landed.", 'just', 'yet'],
        ["She's just started.", 'just', 'yet'],
        ["They've just arrived.", 'just', 'yet'],
        ["He's just returned.", 'just', 'yet'],
        ["The kettle hasn't boiled yet.", 'yet', 'just'],
        ["The pizza hasn't cooled yet.", 'yet', 'just'],
        ['Has the shop opened yet?', 'yet', 'just'],
        ['Has the doctor called yet?', 'yet', 'just'],
      ]),
      // A present perfect, a comma, then so or but and the result now. Seven rows set have against has, five spoil a regular participle (cooked / cook), two an
      // irregular one (flown / flew). Each sentence has one have or has, the first clause ends in the participle or a bare noun (the comma fixes its last word, and
      // a, an, the or a possessive never follows the participle: «her hurt foot» would give a second Build order), and it has at most one determiner-led noun
      // phrase; now, where it occurs, ends the sentence. The base verb of a spoiled participle is never a noun that could stand alone after have (no work, paint).
      // No time word and no already, just, yet, ever or never. The result clause ends on a verb or its object (so we can rest, so we are staying, so we miss them),
      // never on be + an adjective («it is quiet» also builds as «it is so quiet»).
      ...items('result-now', 'form', [
        ['The snow has melted, so we can go out.', 'has', 'have'],
        ['The milk has spoiled, so we are buying more.', 'has', 'have'],
        ['The player has recovered, so he is training.', 'has', 'have'],
        ['The lesson has ended, so we are leaving.', 'has', 'have'],
        ['You have passed, so you can relax.', 'have', 'has'],
        ['The workers have finished, so we can cross.', 'have', 'has'],
        ['Our guests have departed, so we can rest.', 'have', 'has'],
        ['Granny has cooked dinner, so we can eat now.', 'cooked', 'cook'],
        ['They have packed, so they can leave.', 'packed', 'pack'],
        ['The waiter has apologised, so we are staying.', 'apologised', 'apologise'],
        ['The neighbours have moved, so we miss them.', 'moved', 'move'],
        ['My sister has applied, so she is waiting.', 'applied', 'apply'],
        ['The bird has flown, so we are searching now.', 'flown', 'flew'],
        ['The kids have eaten, but they want sweets.', 'eaten', 'ate'],
      ]),
      // A finished-past marker ends the sentence, after a concrete object or the verb and never after an event noun (a «concert yesterday» reads as a noun phrase,
      // and then the present perfect is natural): yesterday, last night, last week, last month, last year, last summer, last Friday, or a number + days, weeks or
      // years + ago. The answer is the past simple right after a pronoun subject; the twin is have or has + the same participle, which the marker rules out.
      // Two yesterday, two last night, three ago and one of each other marker. No already, just, yet, ever or never.
      ...items('perfect-vs-past-simple', 'meaning', [
        ['I left my umbrella yesterday.', 'left', 'have left'],
        ['She drew a picture last night.', 'drew', 'has drawn'],
        ['We bought a kite last week.', 'bought', 'have bought'],
        ['He broke a plate last month.', 'broke', 'has broken'],
        ['They sold their car two years ago.', 'sold', 'have sold'],
        ['She wrote a story last summer.', 'wrote', 'has written'],
        ['We travelled by train last year.', 'travelled', 'have travelled'],
        ['You sent me a card last Friday.', 'sent', 'have sent'],
        ['He wrapped a present yesterday.', 'wrapped', 'has wrapped'],
        ['They built a bridge two weeks ago.', 'built', 'have built'],
        ['I found a coin two days ago.', 'found', 'have found'],
        ['It rained last night.', 'rained', 'has rained'],
      ]),
    ],
  },
];
