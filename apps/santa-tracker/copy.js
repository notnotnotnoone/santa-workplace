/* Santa Tracker: every word the visitor sees, in one place (Neon may polish these). */
const santaTrackerCopy = {
  kicker: 'Practice Flight',
  banner(countdown) {
    if (countdown.kind === 'tonight') return "Tonight's the night";
    return `${countdown.days} ${countdown.days === 1 ? 'day' : 'days'} to Christmas Eve`;
  },
  vote: 'Where should Santa fly next?',
  voteHintPhones: 'Vote on your phone',
  voteHintOffline: 'Click a city or press 1, 2 or 3',
  tags: ['Quick hop', 'Long haul', 'Wild card'],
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
