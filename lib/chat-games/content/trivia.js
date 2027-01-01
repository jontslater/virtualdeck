'use strict';

// "#category" headers, then "question|correct|wrong|wrong|wrong"
const TRIVIA = [];
{
  let category = '';
  for (const line of `
#animals
How many legs does a spider have?|Eight|Six|Four|Ten
What is the largest animal on Earth?|Blue whale|African elephant|Giraffe|Great white shark
Which is the fastest land animal?|Cheetah|Lion|Horse|Greyhound
What is a baby kangaroo called?|Joey|Cub|Kit|Calf
What is a baby dog called?|Puppy|Kitten|Foal|Kid
What is a baby horse called?|Foal|Calf|Lamb|Fawn
What is a baby swan called?|Cygnet|Duckling|Gosling|Owlet
What do giant pandas mostly eat?|Bamboo|Eucalyptus|Fish|Berries
What do koalas mostly eat?|Eucalyptus leaves|Bamboo shoots|Acorns|Seaweed
How many arms does an octopus have?|Eight|Six|Ten|Twelve
How many hearts does an octopus have?|Three|One|Two|Five
Which of these animals is a mammal?|Dolphin|Shark|Tuna|Octopus
Which of these birds cannot fly?|Ostrich|Eagle|Pigeon|Parrot
What is a group of lions called?|Pride|Pack|School|Flock
What is a group of fish swimming together called?|School|Herd|Pride|Litter
What can a caterpillar grow up to be?|Butterfly|Beetle|Dragonfly|Ladybug
What is a baby frog called?|Tadpole|Guppy|Nymph|Grub
Which animal is the tallest in the world?|Giraffe|Elephant|Camel|Moose
Which horse-like animal has black and white stripes?|Zebra|Leopard|Giraffe|Rhino
Where do polar bears live in the wild?|The Arctic|Antarctica|The Sahara|The Amazon
Which animal is known as the "ship of the desert"?|Camel|Horse|Donkey|Llama
How many legs does an insect have?|Six|Four|Eight|Ten
What sweet food do bees make and store in their hive?|Honey|Syrup|Jam|Butter
Which mammal is capable of true flight?|Bat|Flying squirrel|Sugar glider|Ostrich
#nature
What do bees collect from flowers to make honey?|Nectar|Sap|Dew|Resin
What part of a plant absorbs water from the soil?|Roots|Petals|Leaves|Flowers
Which tree produces acorns?|Oak|Maple|Pine|Birch
What is the main cause of ocean tides?|The Moon's gravity|Ocean fish|Earthquakes|Volcanoes
What is molten rock called once it erupts onto the surface?|Lava|Granite|Marble|Quartz
What is a scientist who studies weather called?|Meteorologist|Geologist|Biologist|Zoologist
What instrument measures temperature?|Thermometer|Barometer|Compass|Ruler
What is the process of water turning into vapor called?|Evaporation|Condensation|Freezing|Melting
#science
Which planet is known as the Red Planet?|Mars|Venus|Jupiter|Saturn
Which is the largest planet in our solar system?|Jupiter|Saturn|Earth|Neptune
Which planet is closest to the Sun?|Mercury|Venus|Earth|Mars
Which planet is famous for its bright, wide rings?|Saturn|Mars|Mercury|Venus
How many planets are in our solar system?|Eight|Seven|Nine|Ten
What star is at the center of our solar system?|The Sun|Polaris|Sirius|Vega
What is the chemical formula for water?|H2O|CO2|O2|NaCl
At what Celsius temperature does water freeze?|0 degrees|10 degrees|32 degrees|100 degrees
At what Celsius temperature does water boil at sea level?|100 degrees|50 degrees|90 degrees|212 degrees
What force pulls objects toward the ground?|Gravity|Magnetism|Friction|Static
Which gas in the air do humans need to survive?|Oxygen|Helium|Carbon dioxide|Hydrogen
What is the center of an atom called?|Nucleus|Electron|Orbit|Shell
Which organ pumps blood around the body?|Heart|Lungs|Liver|Stomach
Which organs help us breathe?|Lungs|Kidneys|Liver|Stomach
How many bones are in the adult human body?|206|106|306|406
Which of these is the hardest natural material?|Diamond|Gold|Iron|Quartz
What is the name of our galaxy?|Milky Way|Andromeda|Whirlpool|Sombrero
Who developed the theory of relativity?|Albert Einstein|Isaac Newton|Galileo Galilei|Charles Darwin
Which scientist is linked to a falling apple and gravity?|Isaac Newton|Nikola Tesla|Marie Curie|Thomas Edison
#geography
What is the largest ocean on Earth?|Pacific|Atlantic|Indian|Arctic
Which desert covers much of North Africa?|Sahara|Gobi|Kalahari|Mojave
What is the capital of France?|Paris|Rome|Madrid|Berlin
What is the capital of Japan?|Tokyo|Kyoto|Osaka|Seoul
What is the capital of Italy?|Rome|Milan|Venice|Naples
What is the capital of Canada?|Ottawa|Toronto|Vancouver|Montreal
What is the capital of Australia?|Canberra|Sydney|Melbourne|Perth
What is the capital of Spain?|Madrid|Barcelona|Lisbon|Seville
What is the capital of Egypt?|Cairo|Alexandria|Giza|Luxor
What is the capital of the United Kingdom?|London|Manchester|Edinburgh|Dublin
Which is the tallest mountain above sea level?|Mount Everest|K2|Kilimanjaro|Denali
In which country are the Great Pyramids of Giza?|Egypt|Mexico|Peru|Greece
In which country does the Eiffel Tower stand?|France|Italy|Belgium|Spain
In which city is the Colosseum?|Rome|Athens|Paris|Istanbul
In which country do wild kangaroos and koalas live?|Australia|Brazil|India|South Africa
Which is the largest country by area?|Russia|Canada|China|United States
Which continent is the coldest?|Antarctica|Europe|Asia|South America
Which river flows through Cairo?|Nile|Amazon|Danube|Thames
In which country is Mount Fuji?|Japan|China|Nepal|India
Which European country is shaped like a boot?|Italy|Greece|Portugal|Norway
Which is the smallest country in the world?|Vatican City|Monaco|Malta|San Marino
In which country would you find the Taj Mahal?|India|Iran|Turkey|Egypt
#food
What fruit is dried to make raisins?|Grapes|Plums|Cherries|Figs
What is the main ingredient in guacamole?|Avocado|Peas|Lime|Cucumber
Which nut is used to make marzipan?|Almond|Walnut|Peanut|Cashew
What is tofu traditionally made from?|Soybeans|Rice|Wheat|Lentils
What is the main ingredient of hummus?|Chickpeas|Black beans|Peas|Potatoes
Which vegetable makes many people cry when chopped?|Onion|Carrot|Celery|Pepper
Which grain is used to make traditional risotto?|Rice|Barley|Oats|Quinoa
Which fruit has its seeds on the outside?|Strawberry|Raspberry|Blueberry|Kiwi
What is the main ingredient in a traditional omelet?|Eggs|Flour|Cheese|Milk
#history
Who was the first person to walk on the Moon?|Neil Armstrong|Buzz Aldrin|Yuri Gagarin|John Glenn
In which year did the Titanic sink?|1912|1905|1920|1898
Who was the first President of the United States?|George Washington|Abraham Lincoln|Thomas Jefferson|John Adams
Who painted the Mona Lisa?|Leonardo da Vinci|Michelangelo|Raphael|Vincent van Gogh
Who painted The Starry Night?|Vincent van Gogh|Claude Monet|Pablo Picasso|Rembrandt
Who wrote Romeo and Juliet?|William Shakespeare|Charles Dickens|Jane Austen|Mark Twain
Who wrote Pride and Prejudice?|Jane Austen|Emily Bronte|Mary Shelley|Louisa May Alcott
Who wrote the Sherlock Holmes stories?|Arthur Conan Doyle|Agatha Christie|Jules Verne|H. G. Wells
Who composed the "Moonlight Sonata"?|Beethoven|Mozart|Bach|Chopin
Which ship carried the Pilgrims to America in 1620?|Mayflower|Endeavour|Beagle|Victory
#arts
How many strings does a standard guitar have?|Six|Four|Five|Eight
How many keys does a standard piano have?|88|66|76|100
What color do you get by mixing blue and yellow paint?|Green|Purple|Orange|Brown
What color do you get by mixing red and blue paint?|Purple|Green|Orange|Yellow
What color do you get by mixing red and yellow paint?|Orange|Green|Purple|Brown
What is the Japanese art of paper folding called?|Origami|Ikebana|Calligraphy|Bonsai
In The Wizard of Oz, what color is the road Dorothy follows?|Yellow|Red|Blue|Green
What is the name of the fairy in Peter Pan?|Tinker Bell|Silvermist|Thumbelina|Blue Fairy
What does Pinocchio's nose do when he lies?|It grows|It glows|It falls off|It turns blue
#general
How many days are in a leap year?|366|365|364|367
How many sides does a hexagon have?|Six|Five|Seven|Eight
How many sides does an octagon have?|Eight|Six|Seven|Ten
How many minutes are in two hours?|120|100|90|180
How many players per team are on the field in soccer?|11|9|10|12
How many rings are on the Olympic flag?|Five|Four|Six|Seven
In chess, which piece moves in an L shape?|Knight|Bishop|Rook|Queen
How many squares are on a standard chessboard?|64|48|81|100
How many cards are in a standard deck without jokers?|52|48|54|56
What is the Roman numeral X equal to?|Ten|Five|Fifty|One hundred
How many degrees are in a right angle?|90|45|180|60
How many items are in a dozen?|12|10|20|24
How many zeros are in one thousand?|Three|Two|Four|Six
What is the square root of 81?|Nine|Eight|Seven|Six
`.trim().split('\n')) {
    if (line[0] === '#') { category = line.slice(1); continue; }
    const [question, correct, ...choices] = line.split('|');
    const correctIndex = (TRIVIA.length * 7 + question.length) % 4;
    choices.splice(correctIndex, 0, correct);
    TRIVIA.push({ question, choices, correctIndex, category });
  }
}

module.exports = { TRIVIA };
