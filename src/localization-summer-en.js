import { summerContent } from "./summer-content.js";

const actionLines = `
akiko-0-0 | Rinse the rice | Ren, could you rinse two cups of rice? I'm washing the pot. | Akiko shows Ren how to measure the water with one knuckle.
akiko-0-2 | Hang the clean towels | Could you hang these towels on the rack for me? | Akiko saves the lowest hook for Ren's towel.
akiko-0-3 | Check the weather forecast | It looks like rain again. Can you see what time they're expecting it? | Akiko circles the rainy day so everyone will remember an umbrella.
akiko-1-0 | Wash the hand towels | These towels look exactly alike. Hold on to the blue clip for me, will you? | Akiko gives Ren the blue clip so their towels won't get mixed up.
akiko-1-1 | Pour barley tea | The tea has just cooled. Would you get the cups from the left cupboard? | Akiko pours a cup of mugicha to taste, then passes Ren the pitcher.
akiko-1-2 | Look at old photos | Do you recognize anyone in the picture I took at the station? | Akiko points to the friend smiling beside her. It's Ren's mother.
akiko-1-3 | Share some watermelon | I've cut up the watermelon. How many plates should we put it on? | Akiko takes the slices near the rind because Ren likes the middle.
akiko-2-0 | Fold the napkins | Just a few napkins left. Would you help me fold them? | Akiko folds the last napkin the way Ren just showed her.
akiko-2-1 | Tidy the sewing basket | My favorite needle's fallen to the bottom of the basket again. | Akiko finds the button Ren lost last week.
akiko-2-2 | Peel the green plums | Can you smell the plums? I just took out the jar of sugar. | The smell of plums fills the kitchen when Akiko opens the jar of rock sugar.
akiko-2-3 | Write a note to Ren's mother | I'm writing to your mother. Do you want to add a message? | Akiko asks Ren to add a line about the summer to the letter.
akiko-3-0 | Grate the daikon | We're having grilled fish tonight. Could you grate some daikon to go with it? | Akiko says the daikon Ren grated will make the grilled fish.
akiko-3-1 | Ask where to hang the bath mat | The mat's still damp. I think there's room on the rail by the window. | Akiko points to the rail by the window and takes one end of the mat.
akiko-3-2 | Mend the book spine | The cover is about to come off this one. Can you hold it for a minute? | Akiko holds both covers while Ren presses the spine until the glue dries.
akiko-3-3 | Brew toasted rice tea | I picked out genmaicha today. Would you choose some cups? | Akiko lets Ren choose the cups and waits for him to pour the first brew.
akiko-4-0 | Look over the household budget | Are you setting aside money for your first interview? | Akiko tells Ren how she learned to budget when she first started working.
akiko-4-1 | Change the flowers | I've cut some fresh flowers. Where do you think the vase will last the longest? | Akiko trims the stems. Ren finds a spot that stays out of the afternoon sun.
akiko-4-2 | Wash the lunchboxes | The lunchbox lids are still by the sink. Could you dry those too? | Akiko is surprised that Ren remembered to leave the damp lids apart.
akiko-4-3 | Listen to the neighborhood news | They're announcing the festival buses. Come listen with me. | Akiko writes down the extra bus times for the festival.
akiko-5-0 | Arrange the vegetables | Would you put the tomatoes on the tray? Save the crooked one for me. | Akiko keeps the misshapen tomato because it's the sweetest.
akiko-5-1 | Pick basil for dinner | I need a few young basil leaves for dinner. Could you pick some? | Ren sets the wilted leaves aside while Akiko puts the young ones on a green plate.
akiko-5-2 | Wipe up the tea | There's still a tea ring by your seat. I'll get a cloth if you put away the cups. | Akiko gives Ren the woven coaster she used at his mother's house.
akiko-5-3 | Hang the fresh curtain | The new curtain's dry. Can you hold one end while I hook up the other? | They hang the dry curtain and leave the door open to air out the room.
akiko-6-0 | Open the door to the breeze | The breeze out on the porch has settled down. Could you hold the curtain while I open the door? | Akiko asks Ren to hold the curtain as a breeze comes in from the porch.
akiko-6-1 | Season the rice with vinegar | I've added the vinegar. Fold the rice gently while I fan it. | Akiko fans the rice while Ren turns it gently to keep the grains intact.
akiko-6-2 | Put away the summer postcards | I still have the cards your mother sent me when we were students in this box. | Akiko leaves a space for the postcard Ren plans to send on his first day of work.
akiko-6-3 | Plan next week's meals | What would you like to eat next week? I'm writing the shopping list. | Akiko adds Ren's suggestion in the middle of the page.
haruka-0-0 | Hang up the raincoat | My raincoat is dripping on the floor. Could you hold the door? | Haruka shows Ren how to spread the coat so it won't touch the floor and thanks him for holding the door.
haruka-0-1 | Set the tea by the chair | Is that tea? Let me move my notebook so there's room. | Haruka moves her notebook to make room for the tea Ren brought in.
haruka-0-2 | Sort the sketches | I'm arranging these three sketches by brightness. Can you take a look? | Haruka asks Ren to arrange three sketches by the shade of sunlight.
haruka-0-3 | Listen to a story from work | Today I used the pen I bought on my first day of work again. | Haruka talks about her first day at work and the pen she always carries.
haruka-1-0 | Pick a record | This record has two sides. Pick one to play while we sweep? | Haruka lets Ren choose which side of the record to play while they clean.
haruka-1-1 | Lay the placemats | The stripes keep ending up crooked. Can you check from the other side? | Haruka and Ren turn the placemat until the stripes line up.
haruka-1-2 | Taste the cold noodles | I'm not sure the dipping sauce is salty enough. Could you taste it? | Haruka lets Ren adjust the dipping sauce before taking the noodles out.
haruka-1-3 | Compare the new prints | The only difference is the shade of green. Which one do you like better? | Haruka sets the prints side by side to see which palette Ren prefers.
haruka-2-0 | Slice the bread | I'll cut the bread. Would you like a middle slice or the crunchy end? | Haruka saves the crunchy end of the loaf for Ren.
haruka-2-1 | Wrap the books to return | I need to take these two back. Can you find me some paper to wrap them? | Haruka finds a piece of old paper just wide enough for both books.
haruka-2-2 | Fold the dry towels | Your towel dried first, and I don't know why. | Haruka realizes Ren's towel dried faster because he shook it out thoroughly.
haruka-2-3 | Practice an introduction | Try introducing yourself as if you were in an interview. I'll listen and give you some feedback. | Haruka listens to Ren talk about his first job and offers a short line he can use.
haruka-3-0 | Add up the grocery bill | I'm adding up the receipt. Could you read me the last amount? | Haruka draws up a simple table so everyone can track what they spent.
haruka-3-1 | Pick drawing paper | These two papers take ink differently. Want to try a stroke on each? | Haruka gives Ren two pieces of paper to see which makes a sharper line.
haruka-3-2 | Adjust the fan | Can you feel the breeze from where you are? I'll turn the fan. | Haruka points the fan toward Ren, whose shirt is damp with sweat.
haruka-3-3 | Toast sesame seeds | Can you hear them popping? Could you get me a plate? | Haruka stands by the stove and reminds Ren to pour out the seeds as soon as they smell toasted.
haruka-4-0 | Sort the magazines | There's a résumé layout in this pile that you might be able to use. | Haruka bookmarks a résumé layout that she thinks Ren will like.
haruka-4-1 | Wipe the shelf by the tub | The liner is still wet. Can you lift the tray for a minute? | Haruka holds the soap tray while Ren dries the liner.
haruka-4-2 | Read the draft cover letter | Is this your cover letter? Want to try reading it aloud? | Haruka points out a line that sounds more natural when Ren says it aloud.
haruka-4-3 | File the finished drawing | I finished the color version you picked. Can you open the portfolio for me? | Haruka writes the date under the drawing Ren helped her color.
haruka-5-0 | Unroll the drawing paper | The paper keeps curling up. Put a book on the far corner, will you? | Haruka holds both ends while Ren weighs down the corners with books.
haruka-5-1 | Stir the plum jam | My arm's getting tired from stirring. Can you take a turn? | Haruka trades places with Ren before the jam can catch on the bottom.
haruka-5-2 | Read the bus map | Which route should we take home after the festival? I've got the map here. | Haruka and Ren find the last bus home in case they stay out late.
haruka-5-3 | Set out the dessert bowls | Could you put four bowls on this tray? I'm about to pour the syrup. | Haruka remembers that Ren prefers his jelly with less syrup.
haruka-6-0 | Sort the wooden chopsticks | Guess who used the faded pair as a child. | Ren spots a faded pair of chopsticks. Haruka says she used them when she was little.
haruka-6-2 | Roast the sweet potatoes | They smell ready. Which ones have split open? | Haruka and Ren check the cracks in the skins to find the potatoes that cooked first.
haruka-6-3 | Date the sketch | The sketch is done. Shall I put both our names on it? | Haruka writes Ren's name beside the date she finished the sketch.
yui-0-0 | Lift the stamp off the envelope | I love this goldfish stamp. Can you get it off without tearing it? | Yui gives Ren the goldfish stamp to mark a page in his notebook.
yui-0-2 | Make lemon ice cubes | The tray's empty. Want to try putting a slice of lemon in each slot? | Yui lets Ren add an extra strip of lemon peel to each slot.
yui-0-3 | Pick a morning photo | I printed two pictures from when we first opened the curtains. Which do you like? | Yui likes the one Ren took while the curtains still cast shadows across the floor.
yui-1-0 | Make rice balls | The rice is still warm. Try making one while I get the wrappers. | Yui picks Ren's lopsided rice ball and wraps it more carefully than the others.
yui-1-1 | Label the film canister | I'll forget which roll we used on the rainy day. Do you remember the date? | Yui writes tiny letters on the back to remember when Ren used the roll.
yui-1-2 | Take a photo through the curtains | There's a line of sunlight right on the rail. Want to try with the camera? | Yui draws the curtains slowly so Ren can catch the sunlight on the rail.
yui-1-3 | Wash the paint tray | There's still some green in the corner. Could you get me a dry towel? | Yui dries the tray by the window so they can use it tomorrow.
yui-2-0 | Tune the radio | The radio's full of static. Hold the antenna while I try the dial. | Yui asks Ren to hold the antenna until they pick up the Yokohama station.
yui-2-1 | Make a sign for the sweets | The tray still needs a sign. Would you write the name here? | Yui leaves the lettering a little crooked because it's Ren's handwriting.
yui-2-2 | Caption the photo | I took this just as the rain started. What should we write on the back? | Yui asks Ren what he'd like to call the day it rained out of nowhere.
yui-2-3 | Make popcorn | Hear it popping? Get the big bowl for me, quick. | Yui hands Ren the big bowl just as the last batch bursts open.
yui-3-0 | Dry the cloth bag | The bottom of this bag is soaked. Could you hang it by the window for me? | Yui finds a bus ticket in the bag and asks Ren to save it as a bookmark.
yui-3-1 | Garnish the soda | I just made soda. Want to drop one of the lemon ice cubes in? | Yui puts a small lemon ice cube in the drink Ren just made.
yui-3-2 | Choose a photo for a postcard | I love the shadows we cast in the yard. Which one should we print as a postcard? | Yui picks the picture with all three shadows and asks Ren to find an envelope.
yui-3-3 | Pin the photos up | There's room in the middle of the board. Pick a photo to put there? | Yui lets Ren choose which photo goes in the center.
yui-4-0 | Coil the camera strap | The strap got tangled again. Could you hold one end while I wind it up? | Yui lends Ren a wrist strap so he can take the camera on walks.
yui-4-1 | Find the festival song | I remember the chorus from the festival, but I've forgotten the name. Listen to this. | Yui taps the beat on the table to see whether Ren remembers the chorus.
yui-4-2 | Dry the paintbrushes | The bristles will get ruined if we stand the brushes up wet. Can you put a towel down? | Yui holds the brushes horizontally while Ren lays a clean towel underneath.
yui-4-3 | Count the tickets in the notebook | I found two tickets with different stamps. Which one would you like to keep? | Yui asks Ren to choose between the green stamp and the red one.
yui-5-0 | Pick a ribbon for the pastry box | Help me choose between the blue ribbon and the cream one? | Yui ties a small bow like the one Ren once made for the shopping basket.
yui-5-1 | Wash the dust off the tray | The tray got dusty on the porch. Will you carry it to the sink with me? | Yui shows Ren a streak of paint left from making a festival sign.
yui-5-2 | Set up the photo corner | I want the chair where the sun will hit it tomorrow morning. How's this angle? | Yui moves the chair into the patch of light Ren pointed out so they can shoot tomorrow.
yui-5-3 | Look through the family photos | Which one should we print an extra copy of for Akiko? | Yui stops at a picture with Ren in it and makes a note to get another print.
yui-6-0 | Turn out the jelly | The molds have cooled. Could you turn the first one out onto a plate? | Yui and Ren wait a few seconds before lifting the last mold.
yui-6-1 | Pick an album cover | I'm making the album cover. What color paper should we use? | Yui folds the paper Ren picked, leaving space for the month.
yui-6-2 | Mark the calendar | Do you remember the fireworks date? I'll mark it on the calendar. | Yui draws fireworks next to the date and tells Ren to keep the marker.
yui-6-3 | Listen to the cicadas again | Listen to what I recorded on the porch. You can hear your voice near the end. | Yui plays the porch recording so Ren can hear them calling to each other behind the cicadas.
akiko-rice-joke | Suggest making square rice balls | | Akiko laughs, takes out a square container, and tells Ren to try making the first one.
akiko-flowers-rush | Put the vase near the edge | | Akiko catches the vase when the tablecloth is pulled. She asks Ren to put it in the middle next time.
haruka-tea-quiet | Sit and read a magazine | | Haruka lifts a corner of the magazine so Ren can turn the page. They read quietly for a moment.
haruka-sketch-hurry | Stack every sketch in one pile | | Haruka pulls a page of wet ink from the pile. She asks Ren to check with her before clearing drawings next time.
yui-postcard-joke | Draw another fish on the envelope | | Yui looks at Ren's fish and draws a little speech bubble for it.
yui-popcorn-noise | Shake the bowl to hear the popcorn rattle | | A few kernels go flying. Yui hands Ren the broom and moves the bowl closer to herself.
akiko-letter | Write to Ren's mother | | Akiko suggests telling his mother something he's managed on his own. She waits until he's done before bringing over an envelope.
haruka-interview | Rehearse an interview with Haruka | | Haruka asks about a time Ren needed help. He thinks of his first day in this house.
yui-portrait | Take a photo with Yui | | Yui puts the camera on a shelf, sets the timer, then runs into the frame. Ren wants to send a print to his mother.
`;

const table = (data) =>
  Object.fromEntries(
    data
      .trim()
      .split("\n")
      .map((line) => {
        const [id, ...fields] = line.split("|").map((piece) => piece.trim());
        return [id, fields];
      }),
  );

const roomEnglish = table(`
kitchen | Kitchen | A pitcher of barley tea and woven shopping baskets sit on the counter.
dining | Dining room | There are four seats around the low wooden table and a vase that Akiko refills each week.
living | Living room | The sheer curtains move in front of the window. A fan turns beside the sofa and tea tray.
guest | Ren's room | Akiko has set aside a room for Ren with a low bed, a suitcase, and a notebook for his job search.
akiko | Akiko's room | By the window are the household ledger, some letters, and postcards Akiko has kept since school.
haruka | Haruka's room | The drawing desk faces the window, where Haruka gets enough light to tell similar colors apart.
yui | Yui's room | The board by the desk holds film photos, bus tickets, and little scraps of paper.
bath | Bathroom | A wooden soaking tub sits behind the curtain. Outside it are the sink, a towel rack, and a small ventilating window.
`);

const personEnglish = table(`
ren | Summer guest | He's just finished school and is preparing to look for his first job.
akiko | Friend of Ren's mother | She keeps the house running and knows plenty of stories from when Ren's mother was young.
haruka | Older sister | She works as an illustrator and remembers how nervous she was at her first interview.
yui | Younger sister | She takes a film camera along to photograph daily life at home and around the neighborhood.
`);

const storyEnglish = table(`
market | A Basket from the Market | Akiko and Ren sort vegetables, dried goods, and anything that bruises easily after shopping. Put each item in the right place to get dinner ready.
festival | Paper Lanterns for the Festival | Haruka lays out paper and string on the table. Assemble and hang the lanterns so the family can take them to the matsuri.
fireworks | Before the Fireworks | Yui and Ren gather the mats, fans, and camera in the living room so they can reach the river before the fireworks start.
haruka-empty | An Empty Room | Haruka went out to buy paper. An open notebook lies on her drawing desk. | She's gone out. I wanted to return the magazine I borrowed yesterday.
yui-mirror | In the Morning Mirror | Yui is practicing poses for a photo in front of the mirror. She freezes when she sees Ren. | Did you see all of that? I'm trying to figure out how to pose without blinking right when it takes the picture.
akiko-late-talk | A Talk by Lamplight | Akiko is still awake, writing a letter by lamplight. She pulls out a chair for Ren when she hears the knock. | When your mother was your age, she came here looking for a job too. She called me the night before her interview just to hear a familiar voice.
bath-interrupt | Someone's in the Bathroom | Ren opens the door a crack and hears Akiko from behind the partition. He steps straight back into the hallway. | I'm in here! Come back in a little while, please.
haruka-tv | An Afternoon in Front of the TV | On Monday afternoon, Akiko and Yui are both out. Haruka is on the sofa watching a cooking show. | I'm watching them make omurice. I still haven't figured out how they wrap the rice in egg without tearing it. Want to watch together?
yui-kitchen-soda | Thursday Afternoon Soda | Ren, want to try making lemon soda? I'm deciding between adding more ice or a little lemon peel.
yui-kitchen-soda-after | Lemon on the Rim | That smells much better. Who should we save the other glass for?
haruka-music | A Tune from Haruka | I'm practicing something to send a friend. I still stumble at the chord change. Want to hear it?
haruka-music-after | After the Last Note | The hard part went by quickly this time. Did you hear anything I should play again?
haruka-song-talk | The Song by the Window | You heard that? I remember the tune, but only a couple of lines my mother used to sing when I was little.
haruka-song | Singing by the Window | From the doorway, Ren hears Haruka singing softly by the window. She hasn't noticed him.
together | A Date for Next Time | Dinner goes on until the tea has gone cold. Yui pastes a family photo into the album, Haruka tucks the address for Ren's interview inside, and Akiko opens the calendar to plan dinner once he starts work. Ren realizes there's already somewhere in this city he can come home to.
farewell | Goodbye, Summer | At the end of August, Ren pulls his suitcase over the threshold. He thanks Akiko, Haruka, and Yui, then takes a bus to his rented room near the interview. Crossing the bridge, he looks back toward the house just as its porch lights go out.
`);

const choiceEnglish = table(`
leave-note | Leave the magazine and a note at the door | When she comes home, Haruka sees the note and thanks Ren for leaving the drawing desk as it was.
return-later | Take the magazine back and wait for Haruka | Ren closes the door gently and takes the magazine back to his room.
help-pose | Count to three so Yui can try again | Ren counts to three. Yui tries again and pulls up a chair so they can look at the picture together.
wave-mirror | Wave at the people in the mirror | Yui waves back. They both laugh when they realize they're greeting four people in the mirror.
talk-job | Tell Akiko what worries Ren about his first job | Akiko listens, then tells Ren to call her if he'd like to practice before the interview.
say-goodnight | Wish Akiko good night and close the door | Akiko nods, finishes her letter, and turns off the overhead light.
apologize | Apologize and close the door | Ren shuts the door, taps twice from the hallway by way of an apology, and steps back.
mark-occupied | Apologize and hang up the Occupied sign | Ren hangs the sign on the hook outside. Akiko calls out to thank him.
watch-together | Sit and watch with Haruka | They watch the chef flip the egg. Haruka rewinds that part so Ren can jot down how it's done.
ask-sports | Ask to switch to the match | Haruka asks Ren to wait until the chef flips the egg, then hands him the remote when the ads come on.
try-lemon | Try a strip of lemon peel | Yui rubs the peel around the rim and holds the glass up for Ren to smell.
just-ice | Add ice and take it to the table | Yui drops in two more ice cubes and passes Ren a coaster.
save-for-akiko | Cover it and save it for Akiko | Yui covers the glass with a small plate and puts it in the refrigerator.
drink-together | Split it into two small glasses | Yui shares out the soda, down to the last few ice cubes.
play-music | Listen and count the beat with Haruka | Haruka draws up a chair and settles the instrument in her lap.
give-space | Give Haruka some space to practice | Ren closes the living room door gently to keep out the noise from the hallway.
praise-last-phrase | Compliment how Haruka holds the last note | Haruka plays the last note one more time, then makes a mark on the edge of the sheet music.
say-thanks | Thank Haruka for letting Ren listen | Haruka folds the sheet music and says she'll play the whole piece next time.
ask-accompaniment | Ask whether Haruka wants to sing with accompaniment | Haruka opens her sheet music and points out where Ren should come in.
remember-melody | Say that Ren recognizes the tune | Haruka sings the final two lines again while Ren tries to recall where he heard them.
stay-and-listen | Stay and listen | Ren stands quietly until the song ends. Haruka turns around when he taps lightly on the doorframe.
leave-quietly | Leave | Ren backs away from the door so Haruka can keep singing.
`);

function pairs(collection, fields, translations) {
  return collection.flatMap((item) =>
    fields.flatMap((field, index) => {
      const translated = translations[item.id]?.[index];
      return item[field] && translated ? [[item[field], translated]] : [];
    }),
  );
}

export const summerEnglish = [
  [summerContent.title, "A Summer to Remember"],
  [
    summerContent.intro,
    "Ren is eighteen and has just finished his high school exams. He comes to Yokohama to look for work and stays with Akiko, a close friend of his mother's. Akiko lives with her two grown daughters, Haruka and Yui. Ren has three months to settle into the household, help with special occasions, and make a few memories to take with him.",
  ],
  ...pairs(summerContent.rooms, ["name", "description"], roomEnglish),
  ...pairs(summerContent.people, ["role", "description"], personEnglish),
  ...pairs(
    summerContent.actions,
    ["label", "prompt", "text"],
    table(actionLines),
  ),
  ...pairs(summerContent.milestones, ["title", "description"], storyEnglish),
  ...pairs(
    summerContent.encounters,
    ["title", "description", "dialogue"],
    storyEnglish,
  ),
  ...pairs(summerContent.dialogues, ["title", "prompt"], storyEnglish),
  ...pairs(summerContent.observations, ["title", "prompt"], storyEnglish),
  ...pairs(summerContent.endings, ["title", "text"], storyEnglish),
  ...pairs(
    [
      ...summerContent.encounters,
      ...summerContent.dialogues,
      ...summerContent.observations,
    ].flatMap((item) => item.choices ?? []),
    ["label", "text"],
    choiceEnglish,
  ),
];
