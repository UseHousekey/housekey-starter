/** One question a day, in order. Change, add or remove as you like. */
const questions: { en: string; nl: string }[] = [
  { en: 'What made you laugh today?', nl: 'Waar moest je vandaag om lachen?' },
  { en: 'What are you having for dinner?', nl: 'Wat eet je vanavond?' },
  { en: 'Which song is stuck in your head?', nl: 'Welk liedje zit er in je hoofd?' },
  { en: 'What would you do with an extra hour today?', nl: 'Wat zou je doen met een uur extra vandaag?' },
  { en: 'What is the best thing in your fridge right now?', nl: 'Wat is het lekkerste in je koelkast op dit moment?' },
  { en: 'Who did you talk to today?', nl: 'Wie heb je vandaag gesproken?' },
  { en: 'What is outside your window?', nl: 'Wat zie je buiten je raam?' },
  { en: 'Which smell do you love?', nl: 'Welke geur vind je heerlijk?' },
  { en: 'What did you learn this week?', nl: 'Wat heb je deze week geleerd?' },
  { en: 'Which small thing went well today?', nl: 'Welk klein ding ging vandaag goed?' },
  { en: 'Where would you like to wake up tomorrow?', nl: 'Waar zou je morgen wakker willen worden?' },
  { en: 'Which film can you watch again and again?', nl: 'Welke film kun je steeds opnieuw kijken?' },
  { en: 'What are you looking forward to?', nl: 'Waar kijk je naar uit?' },
  { en: 'What is the oldest thing in your room?', nl: 'Wat is het oudste ding in je kamer?' },
  { en: 'Sweet or salty today?', nl: 'Zoet of hartig vandaag?' },
  { en: 'Which word do you use too often?', nl: 'Welk woord gebruik je te vaak?' },
  { en: 'What would your window say about you?', nl: 'Wat zou jouw raam over jou zeggen?' },
  { en: 'What did you want to be when you were eight?', nl: 'Wat wilde je worden toen je acht was?' },
  { en: 'Which animal fits your mood today?', nl: 'Welk dier past bij je humeur van vandaag?' },
  { en: 'What should we do together soon?', nl: 'Wat moeten we binnenkort samen doen?' },
  { en: 'What is the last photo you took?', nl: 'Wat is de laatste foto die je maakte?' },
  { en: 'Who deserves a compliment today?', nl: 'Wie verdient er vandaag een compliment?' },
  { en: 'What are you putting off?', nl: 'Wat stel je steeds uit?' },
  { en: 'Which dish should everyone try once?', nl: 'Welk gerecht moet iedereen een keer proeven?' },
  { en: 'What is the best advice you ever got?', nl: 'Wat is het beste advies dat je ooit kreeg?' },
  { en: 'What did the weather do to your day?', nl: 'Wat deed het weer met je dag?' },
  { en: 'Which book, show or game are you in now?', nl: 'Met welk boek, welke serie of welk spel ben je nu bezig?' },
  { en: 'What is your favourite spot at home?', nl: 'Wat is je lievelingsplek in huis?' },
  { en: 'What did you find today that you had lost?', nl: 'Wat vond je terug dat je kwijt was?' },
  { en: 'Describe today in three words.', nl: 'Beschrijf vandaag in drie woorden.' },
];

export function questionFor(day: string, locale: string): string {
  const number = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  const question = questions[number % questions.length]!;
  return locale === 'nl' ? question.nl : question.en;
}
