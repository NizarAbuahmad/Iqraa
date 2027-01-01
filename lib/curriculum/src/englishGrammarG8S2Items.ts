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
      // A one-syllable adjective takes -er (with than) or -est (with the); the distractor puts more or most before it. No adjective
      // that also takes more (clever, quiet, simple, happy), and none whose more-form reads as a noun («more light»).
      ...items('short-er-est', 'form', [
        ['This room is colder than mine.', 'colder', 'more cold'],
        ['She is the tallest girl in class.', 'tallest', 'most tall'],
        ['My cousin is younger than me.', 'younger', 'more young'],
        ['The blue bag is cheaper than the red one.', 'cheaper', 'more cheap'],
        ['The red car is the fastest one.', 'fastest', 'most fast'],
        ['Our house is bigger than theirs.', 'bigger', 'more big'],
        ['That is the longest road in town.', 'longest', 'most long'],
        ['My grandfather is the oldest in our family.', 'oldest', 'most old'],
        ['A mouse is smaller than a cat.', 'smaller', 'more small'],
        ['The door is wider than the window.', 'wider', 'more wide'],
        ['Aqaba is hotter than Amman in summer.', 'hotter', 'more hot'],
        ['He is the strongest boy in our team.', 'strongest', 'most strong'],
        ['This is the deepest pool in town.', 'deepest', 'most deep'],
        ['The blue pen is the shortest of all.', 'shortest', 'most short'],
      ]),
      // A long adjective takes more (with than) or most (with the); the distractor adds -er or -est to the whole adjective.
      ...items('more-most', 'form', [
        ['Her story is more interesting than his.', 'more interesting', 'interestinger'],
        ['It is the most expensive shop in town.', 'most expensive', 'expensivest'],
        ['Her dress is more beautiful than mine.', 'more beautiful', 'beautifuler'],
        ['That is the most dangerous street in the city.', 'most dangerous', 'dangerousest'],
        ['My bed is more comfortable than the floor.', 'more comfortable', 'comfortabler'],
        ['The last question was the most difficult.', 'most difficult', 'difficultest'],
        ['Sleep is more important than TV.', 'more important', 'importanter'],
        ['Football is the most popular sport at school.', 'most popular', 'popularest'],
        ['Fresh bread is more delicious than old bread.', 'more delicious', 'deliciouser'],
        ['It was the most exciting match of the year.', 'most exciting', 'excitingest'],
        ['The lesson was more boring than the video.', 'more boring', 'boringer'],
        ['Petra is the most beautiful place in Jordan.', 'most beautiful', 'beautifulest'],
        ['A taxi is more expensive than a bus.', 'more expensive', 'expensiver'],
        ['This is the most crowded beach in Aqaba.', 'most crowded', 'crowdedest'],
      ]),
      // good and bad have their own forms: better, best, worse, worst. The distractor doubles the comparison or builds it on good.
      // Not badder or baddest (slang uses them), not farther or further, not more good or more bad (some sentences accept them).
      ...items('irregular', 'form', [
        ['My new bike is better than my old one.', 'better', 'gooder'],
        ['Her English is better than mine.', 'better', 'more better'],
        ['Fresh juice is better than soda.', 'better', 'gooder'],
        ['She is the best player in our team.', 'best', 'goodest'],
        ['This is the best book in the library.', 'best', 'most best'],
        ['He is the best cook in the family.', 'best', 'goodest'],
        ['The weather is worse today than yesterday.', 'worse', 'worser'],
        ['My cold is worse than it was.', 'worse', 'more worse'],
        ['Traffic is worse in Amman than in Aqaba.', 'worse', 'worser'],
        ['This is the worst film I have seen.', 'worst', 'most worst'],
        ['It was the worst storm of the year.', 'worst', 'most worst'],
        ['This is the worst song on the album.', 'worst', 'most worst'],
      ]),
    ],
  },
  {
    lessonId: L('u6_l4'),
    statement: 'I can use too and (not) enough to talk about the quantity of something.',
    items: [
      // too much goes with an uncountable noun and too many with a plural one, and the noun follows at once; the distractor is the other.
      ...items('too-much-many', 'form', [
        ['There is too much traffic on this road.', 'too much', 'too many'],
        ['We have too many books in this bag.', 'too many', 'too much'],
        ['I drank too much water after the game.', 'too much', 'too many'],
        ['There are too many people on the bus.', 'too many', 'too much'],
        ['Mum put too much salt in the soup.', 'too much', 'too many'],
        ['The teacher gave us too many tests.', 'too many', 'too much'],
        ['He eats too much bread at breakfast.', 'too much', 'too many'],
        ['There are too many cars in the city.', 'too many', 'too much'],
        ['We have too much homework today.', 'too much', 'too many'],
        ['My sister has too many shoes.', 'too many', 'too much'],
        ['My brother drinks too much milk at night.', 'too much', 'too many'],
        ['There are too many mistakes on this page.', 'too many', 'too much'],
        ['We had too much rain last winter.', 'too much', 'too many'],
        ['The children ate too many sweets.', 'too many', 'too much'],
      ]),
      // enough goes directly before its noun, in a positive, a negative or a question; the distractor is «enough of» and the same
      // bare noun, which English does not say (it needs «enough of the…»). Never «had enough of», and never with time, room, money,
      // space, reason or courage, where «time enough» and the like are set phrases.
      ...items('enough-noun', 'form', [
        ['We have enough chairs for everyone.', 'enough chairs', 'enough of chairs'],
        ["There isn't enough water in the bottle.", 'enough water', 'enough of water'],
        ['Do we have enough food for lunch?', 'enough food', 'enough of food'],
        ['She has enough pencils for the class.', 'enough pencils', 'enough of pencils'],
        ["We don't have enough eggs for the cake.", 'enough eggs', 'enough of eggs'],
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
      // adjective, the distractor is too much. The adjective always follows a form of be («is tall enough», «is too hot»), so it
      // cannot be read as an adverb (run fast enough). Never very or much too.
      ...items('too-enough-adjective', 'form', [
        ['My brother is tall enough to reach the shelf.', 'tall enough', 'enough tall'],
        ['He is old enough to go alone.', 'old enough', 'enough old'],
        ['The water is warm enough for the children.', 'warm enough', 'enough warm'],
        ['This bag is big enough for my books.', 'big enough', 'enough big'],
        ['The boy is strong enough to lift it.', 'strong enough', 'enough strong'],
        ['My bike is fast enough to win.', 'fast enough', 'enough fast'],
        ['The box is too heavy to lift.', 'too heavy', 'too much heavy'],
        ['The tea is too hot to drink.', 'too hot', 'too much hot'],
        ['My old coat is too small now.', 'too small', 'too much small'],
        ['I am too tired to play football.', 'too tired', 'too much tired'],
        ['The test was too difficult for the class.', 'too difficult', 'too much difficult'],
        ['The soup is too salty to eat.', 'too salty', 'too much salty'],
      ]),
    ],
  },
];
