'use strict';

// A quiet music-box arrangement of Silent Night. The audio context is only
// constructed on a button press, and each note decays back to silence.
function musicBox() {
  const phrases = [
    [[67,1.5],[69,.5],[67,1],[64,3]],
    [[67,1.5],[69,.5],[67,1],[64,3]],
    [[74,2],[74,1],[71,3]],
    [[72,2],[72,1],[67,3]],
    [[69,2],[69,1],[72,1.5],[71,.5],[69,1]],
    [[67,1.5],[69,.5],[67,1],[64,3]],
    [[69,2],[69,1],[72,1.5],[71,.5],[69,1]],
    [[67,1.5],[69,.5],[67,1],[64,3]],
    [[74,2],[74,1],[77,1.5],[74,.5],[71,1]],
    [[72,3],[76,3]],
    [[72,1.5],[67,.5],[64,1],[67,1.5],[65,.5],[62,1]],
    [[60,6]]
  ];
  const chords = [[48,55,64],[48,55,64],[43,55,62],[48,55,64],[41,53,60],[48,55,64],
    [41,53,60],[48,55,64],[43,55,62],[48,55,64],[43,55,62],[48,55,64]];
  const score = [];
  phrases.forEach((phrase,i) => {
    let time = i*6;
    for (const [note, length] of phrase) {
      score.push([time,note+12,.105,2.6]);
      time += length;
    }
    [0,1,2,1,2,1].forEach((part,j) => score.push([i*6+j,chords[i][part],part?.042:.061,3.5]));
  });
  score.sort((a,b)=>a[0]-b[0]);
  let ac, master, timer, start, index = 0;
  const beat = .59;
  function chime(at,note,gain,decay) {
    const freq = 440 * pow(2,(note-69)/12);
    for (const [ratio,amp] of [[1,1],[2.002,.17],[3.007,.045]]) {
      const voice = ac.createOscillator(), env = ac.createGain();
      voice.frequency.value = freq*ratio;
      env.gain.setValueAtTime(.00001,at);
      env.gain.exponentialRampToValueAtTime(gain*amp,at+.024);
      env.gain.exponentialRampToValueAtTime(.00001,at+decay/ratio);
      voice.connect(env).connect(master);
      voice.start(at); voice.stop(at+decay/ratio+.01);
    }
  }
  function schedule() {
    while (start+score[index][0]*beat < ac.currentTime+.4) {
      const [tick,note,gain,len] = score[index++];
      if (start+tick*beat >= ac.currentTime-.1) chime(start+tick*beat,note,gain,len);
      if (index === score.length) { index = 0; start += 74*beat; }
    }
  }
  return async enabled => {
    if (enabled) {
      if (!ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        master = ac.createGain(); master.connect(ac.destination);
        start = ac.currentTime+.08;
      }
      await ac.resume();
      clearInterval(timer);
      schedule(); timer = setInterval(schedule,120);
    } else if (ac) {
      clearInterval(timer); await ac.suspend();
    }
  };
}
