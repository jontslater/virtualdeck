'use strict';

const lines = (s) => s.split('\n').map((l) => l.trim()).filter(Boolean);

// "prompt with [answer|alternate]"
const SENTENCES = lines(`
A stitch in time saves [nine|9].
The early bird catches the [worm].
Better late than [never].
Actions speak louder than [words].
Don't count your chickens before they [hatch].
Every cloud has a silver [lining].
When it rains, it [pours].
Look before you [leap].
Practice makes [perfect].
Two heads are better than [one|1].
A penny saved is a penny [earned].
Don't put all your eggs in one [basket].
Easy come, easy [go].
Fortune favors the [bold|brave].
Honesty is the best [policy].
If the shoe [fits], wear it.
Keep your chin [up].
Laughter is the best [medicine].
Make hay while the sun [shines].
No pain, no [gain].
Out of sight, out of [mind].
Slow and steady wins the [race].
The grass is always greener on the other [side].
Time flies when you're having [fun].
Where there's a will, there's a [way].
Don't judge a book by its [cover].
A watched pot never [boils].
Beauty is in the eye of the [beholder].
Birds of a feather flock [together].
Home is where the [heart] is.
An apple a day keeps the doctor [away].
Absence makes the heart grow [fonder].
All that glitters is not [gold].
All's well that ends [well].
A picture is worth a thousand [words].
A friend in need is a friend [indeed].
A rolling stone gathers no [moss].
Better safe than [sorry].
Don't cry over spilled [milk].
Every dog has his [day].
Haste makes [waste].
It's the thought that [counts].
Many hands make light [work].
Necessity is the mother of [invention].
Rome wasn't built in a [day].
Strike while the iron is [hot].
The pen is mightier than the [sword].
Too many cooks spoil the [broth|soup].
Variety is the spice of [life].
You can't have your cake and [eat] it too.
The proof of the pudding is in the [eating].
There's no place like [home].
Knowledge is [power].
Patience is a [virtue].
Time is [money].
Good things come to those who [wait].
Good things come in small [packages].
Still waters run [deep].
The squeaky wheel gets the [grease|oil].
If at first you don't succeed, try, try [again].
One good turn deserves [another].
You reap what you [sow].
It's raining cats and [dogs].
That was a piece of [cake].
Let's break the [ice].
She let the cat out of the [bag].
He spilled the [beans].
I'm feeling under the [weather].
It happens once in a blue [moon].
That costs an arm and a [leg].
It's time to hit the [hay|sack].
She's burning the midnight [oil].
I'm on cloud [nine|9].
Hold your [horses]!
Break a [leg]!
It's the best thing since sliced [bread].
He's the apple of my [eye].
They're like two peas in a [pod].
That was the icing on the [cake].
I'm back to square [one|1].
Let's call it a [day].
Don't beat around the [bush].
That's a blessing in [disguise].
We're all in the same [boat].
It's time to face the [music].
I have butterflies in my [stomach].
We'll cross that bridge when we [come] to it.
Let's get the ball [rolling].
Keep your fingers [crossed].
You hit the nail on the [head].
I'm over the [moon].
Let's play it by [ear].
She stole the [show].
That's the last [straw].
Take it with a grain of [salt].
It's a walk in the [park].
Busy as a [bee].
Light as a [feather].
Quiet as a [mouse].
Cool as a [cucumber].
Snug as a bug in a [rug].
Fit as a [fiddle].
Right as [rain].
Happy as a [clam].
Sleep like a [log|baby].
Pleased as [punch].
As easy as [pie|ABC].
Once upon a [time].
And they lived happily ever [after].
Ready, set, [go]!
Peanut butter and [jelly|jam].
Salt and [pepper].
Rise and [shine]!
Long time no [see].
First come, first [served].
Finders keepers, losers [weepers].
The more, the [merrier].
So far, so [good].
Safe and [sound].
`).map((l) => {
  const answers = l.match(/\[(.+)\]/)[1].toLowerCase().split('|');
  return { prompt: l.replace(/\[.+\]/, '____'), answer: answers[0], answers };
});

const FREE_PROMPTS = lines(`
The coziest rainy-day activity is ____.
My favorite comfort food is ____.
The best picnic snack is ____.
I feel happy when ____.
My dream vacation spot is ____.
If I had a superpower, it would be ____.
The perfect Sunday morning starts with ____.
My pet would say ____ if it could talk.
The best smell in the world is ____.
I'd name my pet dragon ____.
The one thing I always lose is ____.
My ideal treehouse would have ____.
If I opened a café, I'd call it ____.
The best way to spend a snow day is ____.
A song that always cheers me up is ____.
If animals could vote, ____ would be in charge.
The secret ingredient in my cooking is ____.
My favorite childhood toy was ____.
I'd love to learn how to ____.
The coziest spot in my home is ____.
If I found a treasure map, I'd look for ____.
The best topping for ice cream is ____.
On a long road trip, I always bring ____.
My autobiography would be titled ____.
The most underrated snack is ____.
If I could talk to one animal, I'd pick ____.
A small thing that makes my day is ____.
The first thing I do when I get home is ____.
My dream job would be ____.
I'd fill a whole swimming pool with ____.
The best season of the year is ____.
If I were a wizard, my first spell would ____.
The perfect gift for a friend is ____.
My favorite thing about autumn is ____.
Tonight I'm looking forward to ____.
The silliest name for a cat is ____.
`);

module.exports = { SENTENCES, FREE_PROMPTS };
