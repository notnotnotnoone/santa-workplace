/* Santa Tracker: every word the visitor sees, in one place (Neon may polish these). */
const santaTrackerCopy = {
  kicker: 'Practice Flight',
  banner(countdown) {
    if (countdown.kind === 'tonight') return "Tonight's the night";
    return `${countdown.days} ${countdown.days === 1 ? 'day' : 'days'} to Christmas Eve`;
  },
  intro: 'Practice flight',
  introSub: 'You choose every stop',
  vote: 'Where should Santa fly next?',
  voteHintPhones: 'Vote for any city on your phone',
  voteHintOffline: 'Click anywhere on the globe',
  topPicks: 'Top picks',
  noVotesYet: 'Waiting for the first vote',
  clickToPick: 'Pick a city on the globe, or press Enter for a surprise',
  headStart: 'Classmates sent wishes from here',
  approved: 'Approved',
  delivered1: 'Delivered',
  letterFrom: (city, index) => `${city} · handwritten letter ${index + 1} of 150`,
  humanFrom: (city, tier, mine) => `${city} · ${mine ? 'your wish' : (tier === 'gold' ? 'Gold' : tier === 'silver' ? 'Silver' : 'Bronze') + ' wish'}`,
  carrying: name => `Carrying ${name}'s wish`,
  forYou: name => `Special delivery for ${name}!`,
  queued: city => `Your wish is next: ${city}`,
  kidIn: city => `A kid in ${city}`,
  locked: name => `Next stop: ${name}`,
  flying: name => `En route to ${name}`,
  togo: km => `${km.toLocaleString('en-US')} km to go`,
  arrived: name => name,
  arrivedSub: 'Special delivery!',
  delivered: 'Presents delivered',
  boost: 'Boost!',
  boosts: n => `${n} ${n === 1 ? 'boost' : 'boosts'}`,
  votes: n => `${n} ${n === 1 ? 'vote' : 'votes'}`
};
