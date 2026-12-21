// Short original synthesized cues. All times are in seconds and pitches in Hz.
(() => {
  const voices = {
    jump:   ['sine', 195, 425, .105, .12],
    land:   ['triangle', 138, 62, .085, .18],
    cut:    ['sawtooth', 315, 82, .075, .11],
    impact: ['triangle', 345, 175, .07, .11],
    defeat: ['triangle', 245, 66, .14, .13],
    knot:   ['sine', 660, 990, .115, .19]
  };
  const mix = window.GRIM_SOUND_MIX;
  if (!mix) return;
  let context, output, bladeSwing, cueBuffers, bossFoley, bossChapter, terrainFoley, playing = false;
  let combatOutput, warningUntil = 0;
  const active = new Set();
  // Bake a mono swish once on audio unlock. The passing blade pushes air first,
  // then its edge hisses and rings briefly as it reaches the active cut.
  function makeBladeSwing(audio) {
    const rate = 24000, duration = .235;
    const buffer = audio.createBuffer(1, Math.round(rate * duration), rate);
    const samples = buffer.getChannelData(0);
    let air = 0, rumble = 0, edge = 0;
    for (let i = 0; i < samples.length; i++) {
      const t = i / rate;
      const pass = t < .072 ? (t / .072) ** 1.4 : Math.exp(-35 * (t - .072));
      const noise = Math.random() * 2 - 1;
      air += (.14 + .36 * pass) * (noise - air);
      rumble += .065 * (air - rumble);
      // The edge has a brighter, shorter scrape and three quiet steel resonances.
      const edgeTime = Math.max(0, t - .044);
      const scrape = (1 - Math.exp(-95 * edgeTime)) * Math.exp(-29 * edgeTime);
      edge += .76 * (noise - edge);
      const phase = 2 * Math.PI * edgeTime;
      const ring = Math.sin(phase * 1847) + .65 * Math.sin(phase * 3023) + .36 * Math.sin(phase * 4379);
      const fade = Math.min(1, (samples.length - 1 - i) / (rate * .012));
      samples[i] = fade * (.32 * pass * (air - rumble) + scrape * (.13 * (edge - air) + .030 * ring));
    }
    return buffer;
  }

  function bossAudio() {
    if (!bossFoley && context && window.GrimBossFoley && window.GRIM_BOSS_BANKS) {
      bossFoley = new window.GrimBossFoley(context, output);
    }
    return bossFoley;
  }

  // Tuned glass and water at the crossing; struck iron and a short brass roll in the mint.
  const vendorNotes={
    wick:[.59,659,.008,.21],water:[.44,392,.13,.16],step:[.23,246,.28,.16],
    star:[.80,988,.01,.20],chain:[.33,219,.29,.16],
    strike:[.51,126,.73,.40],bounce:[.25,884,.15,.16],catch:[.47,583,.22,.23]
  };
  function makeVendorSound(audio,name){
    const [length,hz,rough,volume]=vendorNotes[name],rate=24000;
    const buffer=audio.createBuffer(1,Math.ceil(length*rate),rate),samples=buffer.getChannelData(0);
    const iron=name==='strike'||name==='chain';
    let seed=3719,low=0;
    for(let i=0;i<samples.length;i++){
      const t=i/rate,u=t/length;
      seed=(Math.imul(seed,1664525)+1013904223)|0;
      const noise=(seed>>>0)/2147483648-1;
      low+=.21*(noise-low);
      const phase=2*Math.PI*hz*t;
      const ring=Math.sin(phase)+.50*Math.sin(phase*(iron?2.73:1.998))*Math.exp(-4*u)
        +.27*Math.sin(phase*(iron?5.18:3.02))*Math.exp(-6*u);
      const hit=rough*(low+1.4*(noise-low))*Math.exp(-t*(iron?55:86));
      const tail=ring*Math.exp(-u*(name==='star'?4:6));
      samples[i]=volume*Math.min(1,t/.004,(1-u)*22)*(tail+hit);
    }
    return buffer;
  }

  // Each phrase is a single, cached voice. Short attacks and different registers
  // distinguish a drawn string, minted gold and a banked Soul on a small speaker.
  // Notes are [onset, fundamental Hz, decay length, peak amplitude, pitch change, optional material].
  const chainNotes = [[0, 715, .105, .17, 345], [.077, 940, .115, .16, 410], [.154, 1230, .15, .14, 470]];
  const boneCrack = [[0, 640, .095, .20, -215], [.038, 405, .11, .15, -85]];
  const featherLift = [[0, 335, .16, .15, 205], [.075, 620, .24, .19, -180]];
  const wingJoints = [[0, 420, .085, .19, 95], [.045, 765, .12, .17, 135]];
  const hurtNotes = [[0, 170, .16, .30], [.015, 284, .085, .12]];
  const phrases = {
    'ending-gate':    ['shale', [[0, 163, .42, .23, -52], [.19, 262, .37, .15, -87], [.50, 122, .20, .17]]],
    'ending-souls':   ['gust',  [[0, 523, .44, .15, 136], [.19, 664, .49, .13, 214], [.41, 789, .45, .09, 225]]],
    'chapter-banked': ['glass', [[0, 523, .17, .18], [.11, 784, .22, .16], [.26, 1047, .37, .15]]],
    'shrine-open':    ['shale', [[0, 204, .26, .24, -52], [.12, 340, .25, .16]]],
    'bow-acquired':   ['wood',  [[0, 246, .16, .20], [.045, 740, .11, .14], [.15, 494, .22, .19]]],
    'portal-enter':   ['gust',  [[0, 840, .48, .26, -640], [.19, 510, .35, .21, -320]]],
    'portal-land':    ['shale', [[0, 135, .22, .29], [.043, 248, .16, .18]]],
    'road-jump':      ['wood',  [[0, 410, .075, .17], [.065, 735, .11, .19, 92]]],
    'road-slide':     ['wood',  [[0, 735, .075, .17], [.065, 410, .12, .19, -80]]],
    'summit-low':     ['shale', [[0, 164, .16, .26, -63], [.025, 392, .23, .19, 196, 'metal']]],
    'summit-high':    ['shale', [[0, 224, .16, .23, -80], [.025, 588, .25, .19, 294, 'metal']]],
    'summit-chest':   ['shale', [[0, 135, .27, .34, -82], [.032, 588, .23, .16, -215, 'metal']]],
    'summit-crown':   ['shale', [[0, 159, .33, .34, -101], [.02, 784, .29, .19, -510, 'metal'], [.09, 1175, .32, .15, 0, 'glass']]],
    'stone-lift':     ['shale', [[0, 148, .26, .25, 82], [.09, 287, .19, .16, 73], [.20, 573, .22, .13]]],
    'breaker-ready':  ['metal', [[0, 296, .18, .15, 190], [.055, 882, .18, .12, 0, 'glass']]],
    'breaker-split':  ['shale', [[0, 143, .30, .36, -94], [.018, 74, .25, .27], [.054, 466, .20, .16, -155, 'metal'], [.102, 932, .19, .11, 0, 'glass']]],
    'sling-hook':     ['metal', [[0, 274, .16, .23, 180], [.032, 829, .23, .15, -170, 'glass']]],
    'sling-cast':     ['gust',  [[0, 358, .18, .24, 770], [.06, 561, .14, .12, -330, 'shale']]],
    'sling-split':    ['shale', [[0, 163, .31, .32, -106], [.017, 621, .20, .14, 0, 'metal'], [.108, 1242, .25, .12, 0, 'glass']]],
    'stone-leap':     ['metal', [[0, 466, .115, .16], [.048, 932, .16, .13]]],
    'stone-skim':     ['gust',  [[0, 650, .19, .16, -432]]],
    'stone-spring':   ['shale', [[0, 185, .17, .32, -70], [.02, 572, .16, .16, 430, 'metal'], [.08, 935, .23, .14, 370, 'glass']]],
    'stone-plunge':   ['gust',  [[0, 774, .14, .20, -571]]],
    'stone-seal':     ['shale', [[0, 167, .31, .32, -88], [.034, 356, .13, .2], [.073, 932, .21, .14, 0, 'metal'], [.146, 1398, .27, .14, 0, 'metal']]],
    'twins-rise':     ['glass', [[0, 578, .26, .14], [.095, 866, .22, .16], [.165, 1156, .24, .12]]],
    'twins-crack':    ['glass', [[0, 325, .14, .22, -188], [.026, 1580, .11, .18], [.081, 997, .15, .16]]],
    'twins-turn':     ['gust',  [[0, 388, .24, .21, 830]]],
    'twins-gold':     ['metal', [[0, 692, .16, .14], [.058, 1038, .21, .16], [.14, 1384, .32, .13]]],
    'twins-latch':    ['wood',  [[0, 380, .058, .13], [.054, 925, .08, .16]]],
    'wisp-form':      ['glass', [[0, 930, .22, .15], [.09, 1395, .21, .12]]],
    'wisp-low':       ['glass', [[0, 505, .21, .18, 105], [.10, 758, .19, .13]]],
    'wisp-high':      ['glass', [[0, 1150, .21, .16, -180], [.10, 865, .19, .13]]],
    'wisp-pass':      ['gust',  [[0, 760, .20, .24, -475]]],
    'wisp-break':     ['glass', [[0, 1370, .14, .19], [.033, 1010, .19, .15], [.074, 690, .22, .14]]],
    'prism-low':      ['glass', [[0, 310, .25, .17], [.088, 463, .22, .14], [.17, 620, .16, .10]]],
    'prism-high':     ['glass', [[0, 1250, .25, .16], [.088, 935, .22, .14], [.17, 625, .16, .10]]],
    'saw-1':          ['metal', [[0, 241, .19, .22, -82], [.021, 876, .15, .13, 0, 'glass']]],
    'saw-2':          ['metal', [[0, 299, .18, .21, -90], [.018, 1095, .16, .13, 0, 'glass']]],
    'saw-3':          ['metal', [[0, 356, .18, .21, -96], [.015, 1308, .16, .13, 0, 'glass']]],
    'saw-4':          ['metal', [[0, 451, .18, .21, -99], [.012, 1645, .16, .13, 0, 'glass']]],
    'saw-5':          ['metal', [[0, 552, .24, .21, -119], [.01, 1968, .23, .14, 0, 'glass']]],
    'saw-jam':        ['metal', [[0, 390, .19, .20, -301], [.034, 174, .22, .19, -76]]],
    'saw-out':        ['gust', [[0, 645, .23, .15, -528]]],
    'pierce-glass':   ['glass', [[0, 1490, .12, .17, -320], [.032, 2110, .14, .11]]],
    'pierce-hit':     ['metal', [[0, 321, .22, .23, -182], [.035, 852, .24, .16, 0, 'glass'], [.093, 1278, .29, .13, 0, 'glass']]],
    'wheel-bend':    ['gust', [[0, 460, .21, .18, 990], [.04, 925, .18, .12, 720]]],
    'wheel-hit':     ['glass', [[0, 258, .27, .23, -155], [.023, 1160, .23, .18], [.065, 1740, .25, .12]]],
    'turn-lock':      ['metal', [[0, 254, .21, .24, -104], [.04, 717, .16, .18, -340]]],
    'turn-gold':      ['metal', [[0, 618, .21, .23, 123], [.064, 927, .28, .17, 180,'glass']]],
    'turn-fling':     ['gust',  [[0, 398, .42, .31, -301], [.04, 170, .38, .18, -88,'metal']]],
    'turn-impact':    ['shale', [[0, 158, .47, .35, -110], [.016, 344, .44, .25, -176,'metal'], [.07, 789, .51, .16, -365,'glass']]],
    'bell-snap':     ['metal', [[0, 930, .13, .21, -360], [.035, 1395, .19, .12, -530]]],
    'bell-crash':    ['metal', [[0, 109, .36, .32, -66,'shale'], [.02, 294, .75, .28], [.03, 606, .55, .14], [.065, 883, .38, .10]]],
    'fault-snap':     ['metal', [[0, 480, .14, .24, -175], [.05, 1056, .22, .15, 180,'glass']]],
    'fault-sweep':    ['shale', [[0, 257, .34, .24, -168], [.09, 180, .28, .21, -110,'metal']]],
    'fault-open':     ['glass', [[0, 521, .21, .18, 138], [.075, 782, .26, .16, 196]]],
    'fault-break':    ['shale', [[0, 144, .45, .34, -92], [.025, 467, .21, .2, -290,'metal'], [.09, 1174, .36, .16, -432,'glass']]],
    'fracture-stop':    ['glass', [[0, 935, .33, .21, -650],[.045, 470, .38, .16, -205]]],
    'fracture-store':   ['metal', [[0, 560, .19, .17, 122],[.05, 845, .24, .15, 136,'glass']]],
    'fracture-release': ['gust',  [[0, 258, .35, .27, 535],[.07, 593, .3, .15, 443,'glass']]],
    'fracture-break':   ['shale', [[0, 123, .4, .33, -75],[.01, 517, .36, .21, -53,'glass'],[.08, 782, .45, .16],[.12, 1043, .52, .12]]],
    'fracture-miss':    ['metal', [[0, 420, .22, .18, -178],[.12, 332, .19, .15, -127]]],
    'wire-plant':     ['metal', [[0, 196, .21, .27, -99],[.035, 661, .23, .14, -316]]],
    'wire-tight':     ['glass', [[0, 523, .25, .19, 156],[.07, 784, .23, .17, 218]]],
    'wire-snap':      ['gust', [[0, 188, .2, .25, 495],[.04, 837, .22, .18, -404,'metal']]],
    'wire-slack':     ['metal', [[0, 396, .31, .19, -258]]],
    'wire-crash':     ['shale', [[0, 109, .42, .32, -69],[.03, 277, .31, .22, -149,'metal']]],
    'anvil-lift':     ['shale', [[0, 112, .26, .21, 53], [.08, 310, .27, .13, 170,'metal']]],
    'anvil-glance':   ['shale', [[0, 168, .16, .17, -96]]],
    'anvil-strike':   ['metal', [[0, 147, .23, .25, -64,'shale'], [.025, 587, .40, .21, 57]]],
    'anvil-smash':    ['metal', [[0, 119, .37, .33, -71,'shale'], [.025, 880, .36, .22, -120], [.07, 1174, .31, .17, -240,'glass']]],
    'knell-hit':      ['metal', [[0, 138, .26, .28, -70,'shale'], [.013, 392, .44, .23, -12],[.02, 794, .27, .11]]],
    'knell-double':   ['metal', [[0, 124, .32, .31, -79,'shale'], [.013, 392, .49, .23, -12],[.09, 587, .46, .23],[.11, 1174, .29, .12, 40,'glass']]],
    'slab-board':    ['shale', [[0, 123, .28, .31, -66], [.04, 243, .30, .17, -113,'metal']]],
    'slab-ring':     ['glass', [[0, 688, .16, .18, 84], [.045, 1032, .19, .12, 126,'glass']]],
    'slab-land':     ['shale', [[0, 104, .18, .21, -54]]],
    'slab-smash':    ['shale', [[0, 139, .31, .32, -82], [.026, 432, .22, .19, -170,'metal'], [.078, 1086, .32, .15, 224,'glass']]],
    'ice-freeze':     ['glass', [[0, 960, .21, .17, -330], [.035, 1450, .31, .13, -510,'silk']]],
    'ice-skip':       ['glass', [[0, 518, .21, .24, 290], [.04, 1036, .18, .12, 120]]],
    'ice-double':     ['glass', [[0, 782, .22, .24, 310], [.064, 1564, .27, .13, 158]]],
    'ice-break':      ['shale', [[0, 125, .28, .32, -70], [.02, 720, .31, .2, -410,'glass'], [.05, 1540, .24, .16, -710,'metal']]],
    'pin-kick':       ['shale', [[0, 174, .17, .28, -95], [.03, 490, .34, .16, -360,'metal']]],
    'pin-ready':      ['metal', [[0, 523, .22, .22, 88]]],
    'pin-gold':       ['metal', [[0, 523, .19, .22, 88], [.065, 1046, .27, .17, 157,'glass']]],
    'pin-drive':      ['shale', [[0, 155, .32, .35, -106], [.015, 828, .29, .23, -448,'metal'], [.06, 1146, .32, .13, -655,'glass']]],
    'pin-bump':       ['shale', [[0, 138, .24, .25, -62]]],
    'coal-pop':       ['metal', [[0, 310, .14, .24, 135], [.04, 620, .25, .14, 245,'ember']]],
    'coal-rise':      ['metal', [[0, 465, .16, .25, 210], [.035, 930, .27, .15, 320,'glass']]],
    'coal-smash':     ['shale', [[0, 126, .31, .34, -81], [.02, 380, .36, .18, -207,'metal'], [.08, 1180, .25, .12, -530,'glass']]],
    'draft-lift':     ['gust', [[0, 158, .27, .30, 210], [.03, 372, .31, .18, 455,'ember'], [.095, 596, .19, .12, 370,'glass']]],
    'draft-split':    ['shale', [[0, 144, .25, .29, -80], [.019, 830, .18, .18, -210,'metal'], [.085, 1245, .26, .14, 180,'glass']]],
    'rally-skip':     ['glass', [[0, 650, .22, .15, -320]]],
    'rally-bounce':   ['glass', [[0, 390, .12, .19, 190]]],
    'rally-lob':      ['glass', [[0, 523, .24, .17, 260], [.07, 784, .26, .13, 390]]],
    'rally-bat':      ['metal', [[0, 247, .14, .25, -92], [.014, 932, .18, .20, 336, 'glass']]],
    'rally-hit':      ['shale', [[0, 149, .19, .31, -62], [.025, 698, .21, .17, -128, 'glass']]],
    'rally-finish':   ['shale', [[0, 138, .24, .34, -84], [.03, 932, .30, .19, -93, 'glass'], [.08, 1397, .29, .13, 113, 'glass']]],
    'rally-drop':     ['glass', [[0, 420, .19, .13, -210]]],
    'hook-catch':     ['metal', [[0, 470, .13, .19, -235], [.04, 698, .22, .15, 510, 'silk']]],
    'hook-cut':       ['shale', [[0, 220, .19, .22, -110], [.025, 740, .25, .15, 170, 'glass']]],
    'hook-rise':      ['shale', [[0, 182, .22, .24, -80], [.018, 740, .25, .17, 170, 'glass'], [.082, 1480, .3, .13, 240, 'glass']]],
    'glass-link':     ['glass', [[0, 740, .20, .16, 310], [.028, 1480, .18, .14, -410]]],
    'glass-split':    ['shale', [[0, 190, .22, .26, -95], [.012, 880, .26, .16, -400, 'glass'], [.065, 1320, .28, .14, 290, 'glass']]],
    'light-catch':    ['glass', [[0, 493, .19, .18, 230], [.056, 988, .23, .15, 80]]],
    'light-pair':     ['glass', [[0, 658, .19, .20, 220], [.055, 988, .24, .16], [.11, 1318, .24, .13]]],
    'light-break':    ['shale', [[0, 268, .21, .24, -125], [.031, 1110, .15, .18, -480,'glass'], [.102, 739, .26, .14, 230,'glass']]],
    'prism-pass':     ['silk',  [[0, 1090, .18, .21, -490]]],
    'prism-open':     ['glass', [[0, 700, .19, .16], [.078, 1050, .19, .14]]],
    'prism-break':    ['shale', [[0, 1250, .12, .20], [.043, 887, .17, .17], [.082, 540, .19, .16]]],
    'gate-low':       ['metal', [[0, 174, .19, .22], [.115, 261, .23, .17]]],
    'gate-high':      ['metal', [[0, 698, .19, .19], [.115, 524, .23, .16]]],
    'gate-pass':      ['gust',  [[0, 295, .25, .25, -130], [.029, 530, .13, .12, -190]]],
    'seal-open':      ['metal', [[0, 523, .20, .16], [.10, 784, .24, .15]]],
    'seal-break':     ['metal', [[0, 233, .16, .23], [.05, 698, .15, .15], [.12, 349, .22, .15]]],
    'bat-warn':       ['wing',  [[0, 1140, .075, .14, 650], [.12, 1490, .105, .17, 510]]],
    'skeletal-warn':  ['bone',  [[0, 970, .085, .14, 430], [.10, 1460, .13, .16, 570]]],
    'bat-dive':       ['gust',  [[0, 540, .21, .21, -320], [.071, 325, .16, .13, -130]]],
    'bat-hit':        ['wing',  [[0, 1830, .12, .20, -950]]],
    'bat-down':       ['gust',  [[0, 850, .19, .21, -550], [.082, 370, .20, .17, -180]]],
    'crawler-warn':   ['bone',  [[0, 350, .09, .16], [.065, 456, .08, .14], [.16, 385, .105, .13]]],
    'crawler-close':  ['thorn', [[0, 242, .14, .20, -83], [.037, 468, .12, .16, -220]]],
    'crawler-hit':    ['bone',  [[0, 610, .115, .22], [.018, 370, .11, .13]]],
    'crawler-down':   ['bone',  [[0, 515, .12, .23], [.056, 325, .16, .18], [.125, 215, .15, .16]]],
    'bounce-dive':    ['gust', [[0,620,.15,.11,-508],[.055,276,.10,.09,-175,'wood']]],
    'bounce-1':       ['wood', [[0,137,.13,.19,-72],[.026,275,.15,.14,210,'gust'],[.04,660,.2,.1,0,'glass']]],
    'bounce-2':       ['wood', [[0,163,.13,.19,-84],[.026,340,.14,.14,270,'gust'],[.04,880,.2,.1,0,'glass']]],
    'bounce-3':       ['thorn', [[0,191,.16,.20,-110],[.024,410,.16,.14,320,'gust'],[.04,1109,.2,.1,0,'glass'],[.11,1320,.23,.08,0,'glass']]],
    'pendulum-tick':  ['wood', [[0,325,.09,.15,-130],[.014,740,.22,.13,0,'glass']]],
    'pendulum-tock':  ['wood', [[0,404,.09,.16,-165],[.014,988,.22,.13,0,'glass'],[.085,1480,.22,.10,0,'glass']]],
    'pendulum-strike':['thorn', [[0,182,.19,.20,-110],[.025,351,.14,.17,-200,'wood'],[.045,1175,.32,.10,-110,'glass']]],
    'time-bank':      ['glass', [[.09, 587, .20, .10],[.19, 880, .43, .12]]],
    'time-spend':     ['glass', [[0, 880, .21, .15, -410],[.05, 440, .48, .15, -300],[.12, 168, .54, .13, -104,'silk']]],
    'time-reclaim':   ['glass', [[.06, 587, .17, .11],[.14, 880, .23, .12],[.22, 1175, .54, .13]]],
    'trunk-catch':    ['metal', [[0,580,.14,.19,-240],[.017,183,.22,.22,-85,'wood'],[.102,650,.18,.09,-334]]],
    'trunk-rip':      ['wood', [[0,232,.17,.23,-149],[.039,154,.19,.19,-76,'shale'],[.065,837,.16,.12,-584,'gust']]],
    'spring-bend':    ['wood', [[0,335,.14,.13,-175],[.044,523,.11,.08,-220,'silk']]],
    'spring-release': ['gust', [[0,163,.135,.17,274,'wood'],[.03,362,.17,.13,452],[.071,784,.12,.08,104,'glass']]],
    'moss-run':       ['wood', [[0,142,.095,.18,-72],[.035,362,.14,.14,165,'gust'],[.098,538,.1,.11,98,'wood']]],
    'snare-lift':     ['silk', [[0,241,.23,.16,354],[.074,481,.16,.10,168,'wood']]],
    'snare-pull':     ['gust', [[0,786,.13,.17,-603],[.026,393,.11,.12,-218,'silk']]],
    'snare-slam':     ['wood', [[0,148,.25,.23,-94],[.018,322,.12,.18,-229,'shale'],[.07,622,.29,.10,39,'glass']]],
    'brake-step':     ['shale', [[0,260,.09,.15,-147],[.047,116,.085,.18,-52,'wood']]],
    'chase-step':     ['silk', [[0,196,.13,.16,495],[.038,392,.16,.12,389,'glass']]],
    'chase-hit':      ['wood', [[0,147,.22,.23,-86],[.018,784,.23,.14,-98,'metal'],[.077,1175,.38,.10,42,'glass']]],
    'thread-catch':   ['glass', [[0, 880, .16, .13, -310],[.11, 440, .34, .14, -110],[.23, 330, .43, .10]]],
    'thread-lift':    ['silk', [[0, 160, .28, .20, 330],[.035, 660, .24, .13, 120,'glass'],[.11, 990, .36, .10, 70,'glass']]],
    'bark-1':         ['wood', [[0,342,.12,.14,-206]]],
    'bark-2':         ['wood', [[0,342,.12,.14,-206],[.068,456,.12,.13,-202]]],
    'bark-3':         ['wood', [[0,342,.12,.14,-206],[.068,456,.12,.13,-202],[.136,576,.13,.12,-218]]],
    'bark-bloom':     ['glass',[[0,587,.33,.095,18],[.075,880,.32,.08,12]]],
    'bridge-sprout':  ['wood', [[0,183,.12,.17,-93],[.03,344,.18,.11,196,'silk'],[.09,533,.22,.095,231,'gust']]],
    'bridge-lock':    ['wood', [[0,132,.2,.21,-64],[.028,260,.12,.11,-152],[.053,784,.28,.085,45,'glass']]],
    'crown-land':     ['wood', [[0,118,.23,.19,-66],[.014,226,.13,.12,-127],[.047,490,.21,.08,-330,'gust'],[.105,162,.09,.08,-94]]],
    'crown-rustle':   ['gust', [[0,404,.21,.14,-266],[.03,181,.12,.11,-92,'wood'],[.078,650,.17,.08,-390]]],
    'timber-roll':    ['wood', [[0,185,.13,.17,-106],[.082,123,.14,.15,-61]]],
    'timber-kick':    ['wood', [[0,115,.14,.25,-58],[.017,238,.15,.15,130,'gust']]],
    'timber-crack':   ['shale', [[0,174,.15,.21,-112],[.025,740,.22,.13,128,'glass']]],
    'timber-wing':    ['shale', [[0,190,.16,.2,-120],[.03,740,.19,.13,154,'glass'],[.094,1109,.23,.14,90,'glass']]],
    'wraith-call':    ['gust', [[0,330,.22,.15,-150],[.086,515,.25,.12,-270,'silk']]],
    'wraith-cut':     ['shale', [[0,235,.11,.21,-120],[.042,784,.22,.14,130,'glass']]],
    'mask-split':     ['glass', [[0,587,.16,.15,-240],[.04,988,.2,.13,65],[.11,1318,.24,.11,50]]],
    'shard-catch':    ['glass', [[0,740,.12,.12,98],[.038,1110,.12,.08,75,'silk']]],
    'shard-join':     ['wood', [[0,230,.14,.17,-76],[.014,880,.16,.13,90,'metal'],[.083,1320,.24,.1,118,'glass']]],
    'burr-catch':     ['wood', [[0,292,.15,.18,-116],[.035,659,.2,.12,90,'glass'],[.104,988,.3,.1,32,'silk']]],
    'wall-plant':     ['wood', [[0,134,.12,.22,-73],[.018,385,.11,.09,-220,'gust']]],
    'wall-ready':     ['glass', [[0,587,.13,.11,75],[.045,880,.12,.09,56]]],
    'wall-kick':      ['gust', [[0,180,.1,.19,-92,'wood'],[.02,287,.21,.15,448],[.07,736,.17,.09,320,'silk']]],
    'step-through':   ['gust', [[0,820,.15,.16,-633],[.044,330,.22,.15,650,'glass'],[.11,880,.19,.1,440,'silk']]],
    'step-strike':    ['wood', [[0,211,.19,.23,-148],[.022,1174,.16,.12,-786,'metal'],[.09,587,.3,.14,295,'glass']]],
    'cast-send':      ['gust', [[0,314,.2,.16,602],[.036,587,.18,.11,392,'metal']]],
    'cast-turn':      ['glass', [[0,1318,.18,.15,-616],[.07,880,.26,.11,-440,'silk']]],
    'cast-catch':     ['metal', [[0,440,.12,.16,130],[.036,880,.16,.14,95,'glass'],[.1,1320,.22,.12,82,'glass']]],
    'burr-ram':       ['wood', [[0,162,.22,.28,-102],[.012,744,.16,.15,-498,'metal'],[.07,260,.26,.2,-155,'shale']]],
    'burr-block':     ['metal', [[0,180,.19,.23,-105],[.012,991,.13,.13,-418,'thorn'],[.069,408,.23,.14,-245,'wood']]],
    'briar-draw':     ['silk', [[0,206,.18,.16,396],[.07,660,.14,.09,130,'wood']]],
    'briar-loose':    ['silk', [[0,960,.19,.16,-730],[.018,246,.15,.14,-106,'wood']]],
    'briar-hit':      ['wood', [[0,154,.21,.2,-94],[.022,875,.18,.12,-342,'thorn'],[.064,1180,.22,.09,21,'glass']]],
    'shave-skim':     ['silk', [[0,310,.13,.12,350],[.048,932,.14,.10,-160,'glass']]],
    'shave-clear':    ['glass', [[0,1175,.16,.11,42],[.045,1568,.23,.09,14]]],
    'heart-reap':     ['silk', [[0,196,.15,.14,196],[.056,587,.23,.15,72,'glass'],[.128,880,.32,.13,28,'glass']]],
    'hare-1':         ['wood', [[0,220,.10,.18,-72],[.025,659,.17,.1,55,'silk']]],
    'hare-2':         ['wood', [[0,294,.10,.18,-85],[.025,880,.18,.1,73,'silk']]],
    'hare-3':         ['wood', [[0,330,.10,.18,-96],[.025,988,.2,.1,83,'silk'],[.078,1318,.24,.08,34,'glass']]],
    'bite-wood':      ['wood', [[0,215,.12,.21,-143],[.032,979,.11,.1,-530,'metal']]],
    'bite-heart':     ['wood', [[0,157,.18,.19,-99],[.05,293,.13,.1,-158,'metal']]],
    'bite-finish':    ['wood', [[0,137,.32,.23,-91],[.098,587,.35,.13,196,'glass'],[.16,880,.44,.09,37,'glass']]],
    'sail-open':      ['gust', [[0,178,.31,.18,360],[.08,523,.28,.1,174,'silk']]],
    'sail-flare':     ['gust', [[0,220,.22,.18,510],[.048,659,.23,.13,198,'wing'],[.105,988,.24,.09,114,'glass']]],
    'sail-fold':      ['silk', [[0,550,.17,.16,-340],[.04,330,.15,.11,-204]]],
    'sail-land':      ['wood', [[0,146,.21,.23,-70],[.03,660,.20,.1,44,'glass'],[.09,988,.34,.1,25,'glass']]],
    'cross-skid':     ['silk', [[0,476,.14,.14,-359],[.05,158,.12,.11,-72,'wood']]],
    'cross-turn':     ['metal', [[0,587,.12,.15,125],[.048,1175,.24,.12,67,'glass']]],
    'cross-hit':      ['wood', [[0,196,.31,.24,-136],[.013,1175,.23,.14,-740,'metal'],[.062,98,.34,.23,-56],[.096,587,.35,.11,293,'glass']]],
    'heart-pulse':    ['wood', [[0,110,.17,.22,-40],[.012,660,.24,.13,26,'glass'],[.079,990,.21,.08,22,'glass']]],
    'heart-break':    ['wood', [[0,164,.29,.25,-109],[.024,369,.18,.18,-220,'metal'],[.055,82,.37,.19,-24],[.085,1320,.44,.09,-87,'glass']]],
    'root-rush':      ['silk', [[0,156,.35,.19,460],[.04,110,.22,.17,-66,'wood'],[.12,466,.31,.1,230,'glass']]],
    'root-burst':     ['shale', [[0,197,.24,.18,-140],[.025,622,.28,.14,170,'metal'],[.085,932,.39,.12,72,'glass']]],
    'stag-shadow':    ['glass', [[0,330,.22,.16,90,'silk'],[.1,494,.24,.15],[.2,659,.28,.19],[.31,988,.24,.14]]],
    'stag-go':        ['wood', [[0,196,.2,.12],[.13,294,.26,.14],[.28,392,.37,.13,50,'glass']]],
    'stag-bell':      ['glass', [[0,988,.49,.14],[.04,1480,.4,.09],[.06,330,.42,.16,580,'silk']]],
    'stag-wind':      ['silk', [[0,262,.45,.14,480],[.09,784,.28,.10,185,'glass']]],
    'stag-win':       ['glass', [[0,494,.27,.13],[.1,740,.3,.13],[.21,988,.39,.14],[.23,493,.47,.1]]],
    'stag-pass':      ['wood', [[0,392,.16,.12],[.15,294,.34,.12]]],
    'moth-free':      ['silk', [[.04,494,.20,.09,95],[.125,740,.31,.11,125,'glass']]],
    'moth-rise':      ['silk', [[0,740,.18,.10,184],[.08,988,.25,.11,124]]],
    'moth-catch':     ['glass', [[0,659,.22,.14],[.065,988,.35,.12],[.17,1318,.48,.09]]],
    'moth-call':      ['silk', [[0,659,.23,.16,211],[.095,988,.30,.13,330,'glass']]],
    'moth-crash':     ['wood', [[0,158,.28,.21,-97],[.025,335,.14,.17,-215,'shale'],[.08,1318,.38,.12,-105,'glass']]],
    'moth-echo':      ['glass', [[0,1318,.22,.13,-140],[.045,659,.32,.13],[.06,196,.36,.18,-90,'wood']]],
    'gale-lift':      ['silk', [[0,392,.27,.11,175],[.085,587,.26,.09,225,'glass']]],
    'gale-send':      ['silk', [[0,174,.32,.19,616],[.024,880,.24,.14,-295,'metal'],[.12,1175,.38,.10,80,'glass']]],
    'gale-break':     ['wood', [[0,215,.27,.22,-138],[.036,136,.28,.20,-69,'shale'],[.1,587,.42,.11,162,'silk']]],
    'canopy-rise':    ['wood', [[0, 186, .22, .17, 86],[.075, 370, .28, .13, 93],[.17, 740, .33, .10, 99,'silk']]],
    'canopy-step':    ['wood', [[0, 132, .15, .19, -60],[.036, 659, .25, .11, 20,'glass']]],
    'canopy-wind':    ['silk', [[0, 234, .55, .18, 530],[.048, 392, .38, .13, 182,'glass'],[.16, 784, .48, .12, 274,'glass']]],
    'thorn-wind':     ['thorn', [[0, 182, .19, .18, 122],[.10, 374, .24, .17, 214,'silk']]],
    'reap-cast':      ['gust', [[0,165,.29,.23,410],[.036,322,.24,.12,187,'silk']]],
    'reap-1':         ['wood', [[0,118,.16,.22,-60],[.025,392,.28,.17,14,'glass']]],
    'reap-2':         ['wood', [[0,148,.18,.23,-63],[.025,587,.32,.17,21,'glass']]],
    'reap-3':         ['wood', [[0,175,.22,.25,-85],[.025,784,.38,.16,32,'glass'],[.09,1175,.41,.12]]],
    'reap-fade':      ['gust', [[0,344,.22,.14,-197]]],
    'lash-snap':      ['gust', [[0,244,.11,.14,570],[.05,946,.08,.11,-477,'silk']]],
    'lash-hit':       ['wood', [[0,173,.13,.16,-96],[.03,566,.19,.1,112,'glass'],[.08,849,.2,.09,24,'glass']]],
    'lash-break':     ['wood', [[0,206,.12,.15,-137],[.026,372,.16,.13,-211],[.04,760,.23,.09,-466,'gust']]],
    'vine-1':         ['wood', [[0,176,.15,.18,-60],[.024,440,.26,.16,60,'silk'],[.09,660,.31,.1,12,'glass']]],
    'vine-2':         ['wood', [[0,220,.15,.18,-64],[.024,554,.26,.16,72,'silk'],[.09,831,.31,.1,14,'glass']]],
    'vine-3':         ['wood', [[0,264,.15,.18,-68],[.024,660,.26,.16,83,'silk'],[.09,990,.31,.1,18,'glass']]],
    'dive-drop':      ['gust', [[0,810,.145,.14,-650],[.03,395,.12,.09,-282]]],
    'dive-skid':      ['shale', [[0,147,.15,.26,-90],[.015,494,.23,.15,-324,'gust']]],
    'dive-clear':     ['silk', [[0,412,.11,.12,98],[.052,654,.17,.13,157,'glass']]],
    'boulder-roll':   ['shale', [[0,189,.17,.28,-109],[.07,108,.23,.21,-47],[.16,91,.18,.13,-36]]],
    'boulder-drive':  ['metal', [[0,152,.21,.26,-83],[.025,493,.17,.17,167,'glass'],[.074,740,.15,.14,100]]],
    'boulder-break':  ['wood', [[0,133,.23,.28,-76],[.04,283,.17,.23,-106],[.08,988,.24,.13,53,'glass']]],
    'braid-cross':    ['silk', [[0,660,.11,.16,217],[.024,990,.13,.12,-112,'glass']]],
    'braid-tie':      ['metal', [[0,440,.14,.15,180],[.05,880,.17,.12,90,'glass'],[.09,1320,.20,.09,30,'glass']]],
    'thorn-vault':    ['wing', [[0,185,.16,.19,168],[.041,523,.20,.13,249,'silk'],[.102,1046,.31,.095,44,'glass']]],
    'thorn-split':    ['wood', [[0, 124, .15, .27,-68],[.017, 804, .13, .16, 310,'metal'],[.08, 1046, .42, .13, -320,'glass']]],
    'thorn-crush':    ['thorn', [[0, 210, .16, .24,-130],[.045, 112, .21, .25, -55,'shale'],[.09, 784, .26, .12, 120,'glass']]],
    'bramble-warn':   ['thorn', [[0, 319, .16, .18, 135], [.105, 415, .17, .15, 170]]],
    'bramble-snap':   ['thorn', [[0, 890, .07, .30, -440], [.022, 218, .115, .20]]],
    'bramble-break':  ['thorn', [[0, 610, .09, .23, -265], [.051, 377, .14, .18, -185], [.14, 245, .13, .13]]],
    imp:              ['ember', [[0, 204, .18, .24], [.081, 409, .15, .21]]],
    'chasm-warn':     ['shale', [[0, 510, .11, .17], [.072, 380, .12, .16], [.17, 245, .17, .16]]],
    'chasm-land':     ['shale', [[0, 144, .18, .33], [.039, 259, .12, .17]]],
    'delay-start':    ['metal', [[0, 840, .095, .15], [.066, 670, .13, .14, -50], [.198, 435, .21, .15, -130]]],
    'delay-end':      ['metal', [[0, 445, .13, .14, 90], [.082, 820, .14, .17]]],
    'cleave-hit':     ['metal', [[0, 310, .12, .21, -65], [.024, 660, .085, .12]]],
    'cleave-reach':   ['metal', [[0, 310, .12, .19, -65], [.038, 965, .19, .15, 90, 'glass']]],
    'cleave-miss':    ['gust',  [[0, 510, .18, .15, -265]]],
    'raven-hover':    ['feather', featherLift],
    'skeletal-kick':  ['bone', wingJoints],
    'gravewing-kick': ['bone', [...wingJoints, [.052, 480, .22, .16, 225, 'feather']]],
    'gravewing-hover':['feather', [...featherLift, [.12, 860, .08, .095, -95, 'bone']]],
    'skeletal-fold':  ['bone', [[0, 370, .085, .12, -115]]],
    'wing-fold':      ['feather', [[0, 540, .145, .17, -300]]],
    'wing-spent':     ['feather', [[0, 470, .10, .17, -200], [.105, 306, .095, .12, -85, 'wood']]],
    'fire-warn':      ['ember', [[0, 382, .25, .23], [.068, 875, .09, .20], [.15, 623, .11, .19]]],
    'fire-clear':     ['ember', [[0, 620, .15, .22], [.064, 860, .11, .13]]],
    'ember-quench':   ['ember', [[0, 845, .30, .26], [.039, 315, .18, .18]]],
    'fire-block':     ['metal', [[0, 265, .20, .22], [.028, 660, .19, .12]]],
    'shield-ready':   ['metal', [[0, 330, .14, .15], [.085, 660, .19, .14, 64]]],
    'fire-reflect':   ['metal', [[0, 462, .14, .17], [.049, 924, .19, .16]]],
    'flock-rise':     ['wing',  [[0,645,.12,.17,420],[.084,996,.15,.16,550]]],
    'flock-miss':     ['wing',  [[0,387,.22,.13,-200],[.09,265,.24,.11,-135]]],
    'flock-clear':    ['glass', [[0,493,.21,.15,40,'wing'],[.038,740,.26,.15,28],[.122,988,.32,.14,50]]],
    'silk-warn':      ['silk',  [[0, 517, .22, .16], [.070, 690, .17, .12]]],
    'silk-cut':       ['silk',  [[0, 880, .073, .26], [.021, 395, .13, .21]]],
    'silk-reel':      ['silk',  [[0, 246, .23, .19, 490], [.052, 493, .25, .14, 340], [.14, 147, .15, .16, -62,'wood']]],
    'silk-crash':     ['shale', [[0, 155, .27, .24, -100], [.028, 365, .15, .13, -205], [.09, 740, .27, .13, 130,'silk']]],
    'rider-mount':    ['shale', [[0,164,.18,.21,-52],[.05,329,.22,.19,72,'silk']]],
    'rider-turn':     ['silk',  [[0,440,.17,.24,84],[.06,659,.24,.18,38,'metal']]],
    'rider-ready':    ['glass', [[0,659,.18,.18,64],[.055,988,.24,.17,76],[.11,1318,.23,.12,39]]],
    'rider-strike':   ['shale', [[0,280,.21,.27,-161],[.024,759,.14,.18,-481,'metal'],[.062,135,.3,.28,-74,'wood']]],
    'rider-slip':     ['silk',  [[0,392,.24,.2,-215],[.085,230,.26,.19,-121,'wing']]],
    'stitch-hook':    ['silk',  [[0, 230, .19, .22, 190], [.041, 460, .13, .16, 100,'metal']]],
    'stitch-peg':     ['silk',  [[0, 392, .21, .26, 45], [.028, 784, .14, .16, 40,'wood']]],
    'stitch-cross':   ['silk',  [[0, 587, .20, .25, 38], [.049, 880, .22, .21, 95,'glass']]],
    'stitch-impact':  ['shale', [[0, 181, .30, .29, -112], [.033, 455, .19, .26, -258,'silk'], [.09, 105, .29, .28, -39,'wood']]],
    'silk-pass':      ['silk',  [[0, 291, .13, .12], [.052, 367, .15, .13]]],
    damage:           ['hide',  hurtNotes],
    'lava-guard':     ['hide',  [...hurtNotes, [.095, 560, .24, .16, -340, 'ember']]],
    fallen:           ['metal', [[0, 220, .22, .21], [.09, 165, .28, .19], [.21, 110, .40, .22]]],
    'rewind-heal':    ['glass', [[0, 392, .17, .16], [.09, 587, .20, .19], [.17, 784, .21, .13]]],
    'revive-free':    ['glass', [[0, 262, .32, .20], [.15, 392, .30, .18], [.28, 523, .36, .19]]],
    'revive-paid':    ['metal', [[0, 1047, .085, .15], [.085, 784, .10, .16], [.19, 330, .23, .18], [.30, 495, .30, .18]]],
    'bow-shot':       ['wood',  [[0, 244, .13, .21], [.015, 732, .072, .09]]],
    'flame-shot':     ['wood',  [[0, 244, .12, .19], [.012, 710, .08, .08], [.019, 510, .19, .21, 320, 'ember']]],
    'bolt-ignite':    ['ember', [[0, 885, .12, .23, -280], [.048, 470, .21, .18], [.121, 618, .10, .11]]],
    'bramble-burn':   ['thorn', [[0, 435, .09, .21, -250], [.033, 690, .24, .22, -340, 'ember']]],
    'chain-1':        ['metal', chainNotes.slice(0, 1)],
    'chain-2':        ['metal', chainNotes.slice(0, 2)],
    'chain-3':        ['metal', chainNotes],
    'power-blast':    ['shale', [[0, 218, .25, .27, -104], [.023, 415, .19, .18, -220], [.070, 178, .27, .16, -65, 'gust']]],
    rush:             ['gust',  [[0, 285, .17, .24, 620], [.055, 740, .15, .17, -335]]],
    'rush-impact':    ['hide',  [[0, 190, .14, .30, -64], [.025, 675, .085, .18, -230, 'bone']]],
    'rush-land':      ['shale', [[0, 153, .12, .22, -35], [.04, 294, .13, .12, -48, 'wood']]],
    'rush-block':     ['wood',  [[0, 270, .085, .17], [.067, 203, .12, .16]]],
    'rush-refund':    ['gust',  [[0, 670, .18, .19, -470], [.13, 294, .10, .15, 0, 'metal'], [.20, 440, .15, .15, 0, 'metal']]],
    'bones-burst':    ['bone',  boneCrack],
    'bones-bridge':   ['bone',  [...boneCrack, [.17, 745, .10, .18, -110], [.24, 568, .12, .19, -68], [.31, 322, .17, .21, -45, 'shale']]],
    'bow-ready':      ['wood',  [[0, 835, .077, .12]]],
    'rapid-ready':    ['wood',  [[0, 455, .058, .14], [.037, 910, .086, .13, 0, 'metal']]],
    'rush-ready':     ['metal', [[0, 392, .12, .18], [.075, 588, .17, .19]]],
    'rewind-start':   ['glass', [[0, 880, .19, .16], [.073, 554, .19, .18], [.14, 370, .19, .14]]],
    'rewind-pass':    ['gust',  [[0, 380, .24, .15, -210], [.055, 490, .15, .09, -280, 'glass']]],
    'rewind-return':  ['wood',  [[0, 285, .09, .18], [.046, 570, .15, .14, 0, 'glass']]],
    'rewind-ready':   ['glass', [[0, 554, .15, .15], [.09, 831, .21, .16]]],
    'passive-ready':  ['wood',  [[0, 660, .10, .11], [.055, 825, .11, .09]]],
    'gold-pickup':    ['metal', [[0, 1340, .095, .17]]],
    'soul-pickup':    ['glass', [[0, 523, .20, .21], [.072, 784, .27, .20]]],
    'soul-score':     ['glass', [[0, 523, .13, .15]]],
    'shop-purchase':  ['metal', [[0, 330, .09, .17], [.06, 495, .14, .21], [.12, 660, .17, .17]]],
    'shop-heal':      ['glass', [[0, 440, .17, .17], [.087, 659, .22, .18]]],
    'shop-reroll':    ['wood',  [[0, 415, .08, .15], [.05, 554, .08, .15], [.10, 466, .11, .14]]],
    'shop-refund':    ['metal', [[0, 660, .12, .17], [.08, 495, .15, .17], [.15, 330, .18, .16]]],
    'shop-denied':    ['wood',  [[0, 232, .09, .17], [.083, 196, .10, .15]]]
  };
  // Longer noise tails give the shale its grit and the embers a sustained hiss.
  const timbres = {wood:[1.52, .28, .40], metal:[2.74, .38, .24], glass:[2.01, .29, .025],
    hide:[1.59, .18, .79], shale:[2.39, .29, 1.25, 43, .65], ember:[1.71, .16, 1.55, 21, .20],
    silk:[3.04, .34, .55, 105, .9], wing:[1.99, .18, .38, 82, .92],
    gust:[1.47, .13, 1.38, 19, .28], feather:[1.36, .13, 1.12, 16, .27], bone:[2.82, .38, .78, 96, .77],
    thorn:[1.76, .25, 1.17, 54, .47]};
  function makePhrase(audio, name) {
    const [material, notes] = phrases[name];
    const rate = 24000, end = Math.max(...notes.map(([at,,length]) => at + length));
    const buffer = audio.createBuffer(1, Math.ceil(end * rate) + 1, rate);
    const samples = buffer.getChannelData(0);
    let seed = 71281;
    for (const [at, hz, length, level, pitchChange=0, voice=material] of notes) {
      const [ratio, overtone, strike, noiseDecay=170, tone=1] = timbres[voice];
      const start = Math.round(at * rate), count = Math.floor(length * rate);
      for (let i = 0; i < count; i++) {
        const t = i / rate, u = t / length, phase = 2 * Math.PI * (hz + .5 * pitchChange * u) * t;
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const tap = strike * (seed / 2147483648 - 1) * Math.exp(-noiseDecay * t);
        const ring = Math.sin(phase) + overtone * Math.sin(ratio * phase) * Math.exp(-5 * u);
        samples[start+i] += level * Math.min(1, t / .003, (1-u) * 16) * (tone * ring * Math.exp(-5*u) + tap);
      }
    }
    return buffer;
  }
  const lastCue = new Map();
  const combatCues = new Set(['bow-shot','bow-ready','rapid-ready','shield-ready','fire-block','flame-shot','bolt-ignite','bramble-burn',
    'chain-1','chain-2','chain-3','power-blast','rush','rush-impact','rush-land','rush-block',
    'rush-refund','bones-burst','bones-bridge','raven-hover','skeletal-kick','gravewing-kick',
    'summit-low','summit-high','summit-chest','summit-crown',
    'breaker-ready','breaker-split','sling-hook','sling-cast','sling-split',
    'saw-1','saw-2','saw-3','saw-4','saw-5','saw-jam','saw-out',
    'pierce-glass','pierce-hit','wheel-bend','wheel-hit','bell-snap','bell-crash','slab-board','slab-ring','slab-land','slab-smash',
    'turn-lock','turn-gold','turn-fling','turn-impact',
    'wire-plant','wire-tight','wire-snap','wire-slack','wire-crash',
    'anvil-lift','anvil-glance','anvil-strike','anvil-smash',
    'knell-hit','knell-double',
    'fracture-stop','fracture-store','fracture-release','fracture-break','fracture-miss',
    'fault-snap','fault-sweep','fault-open','fault-break',
    'rally-skip','rally-bounce','rally-lob','rally-bat','rally-hit','rally-finish','rally-drop',
    'hook-catch','hook-cut','hook-rise',
    'ice-freeze','ice-skip','ice-double','ice-break',
    'pin-kick','pin-ready','pin-gold','pin-drive','pin-bump',
    'coal-pop','coal-rise','coal-smash','draft-lift','draft-split','glass-link','glass-split','light-catch','light-pair','light-break',
    'rider-mount','rider-turn','rider-ready','rider-strike','rider-slip',
    'stitch-hook','stitch-peg','stitch-cross','stitch-impact',
    'reap-cast','reap-1','reap-2','reap-3','reap-fade',
    'snare-lift','snare-pull','snare-slam',
    'bark-1','bark-2','bark-3','bark-bloom',
    'bridge-sprout','bridge-lock','crown-land','crown-rustle',
    'trunk-catch','trunk-rip','spring-bend','spring-release','moss-run','brake-step','timber-roll','timber-kick','timber-crack','timber-wing',
    'wall-plant','wall-ready','wall-kick',
    'step-through','step-strike','cast-send','cast-turn','cast-catch',
    'wraith-cut','mask-split','burr-catch','burr-block','burr-ram','shard-catch','shard-join',
    'briar-draw','briar-loose','briar-hit',
    'shave-skim','shave-clear','heart-reap','hare-1','hare-2','hare-3','bite-wood','bite-heart','bite-finish',
    'lash-snap','lash-hit','lash-break','vine-1','vine-2','vine-3','sail-open','sail-fold','sail-flare','sail-land',
    'flock-clear','flock-miss','silk-reel','silk-crash','thread-lift','cross-skid','cross-turn','cross-hit','heart-pulse','heart-break','thorn-vault','chase-step','chase-hit','root-rush','root-burst','stag-shadow','stag-go','stag-bell','stag-wind','stag-win','stag-pass',
    'moth-free','moth-rise','moth-catch','moth-echo','moth-call','moth-crash',
    'bounce-dive','bounce-1','bounce-2','bounce-3',
    'pendulum-tick','pendulum-tock','pendulum-strike',
    'time-bank','time-spend','time-reclaim','gale-lift','gale-send','gale-break','canopy-rise','canopy-step','canopy-wind','gravewing-hover','skeletal-fold','wing-fold','wing-spent','delay-start','delay-end',
    'cleave-hit','cleave-reach','cleave-miss','rewind-start','rewind-pass','rewind-return','rewind-heal']);
  const warnings = new Set(['wraith-call','flock-rise','thread-catch','stone-lift','stone-leap','twins-rise','thorn-wind','chasm-warn','fire-warn','silk-warn','imp','bat-warn','skeletal-warn','bat-dive',
    'crawler-warn','crawler-close','bramble-warn','bramble-snap','road-jump','road-slide','wisp-form',
    'wisp-low','wisp-high','prism-low','prism-high','gate-low','gate-high','damage','lava-guard','fallen']);
  function lowerCombatForWarning(seconds) {
    const now = context.currentTime, gain = combatOutput.gain;
    warningUntil = Math.max(warningUntil, now + seconds);
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(.14, now, .002);
    gain.setTargetAtTime(1, warningUntil, .045);
    mix.score?.duckRoad(now, warningUntil);
  }
  function feedback(name) {
    if (!phrases[name] || !mix.effects.enabled || document.hidden || context?.state !== 'running') return;
    const now = context.currentTime;
    const interval = name === 'shop-denied' ? .22 : name === 'gold-pickup' ? .065 : 0;
    if (interval && now - (lastCue.get(name) ?? -Infinity) < interval) return;
    if (interval) lastCue.set(name, now);
    if (!cueBuffers.has(name)) cueBuffers.set(name, makePhrase(context, name));
    const source = context.createBufferSource();
    source.buffer = cueBuffers.get(name);
    terrainFoley?.duck(source.buffer.duration);
    if (warnings.has(name)) lowerCombatForWarning(source.buffer.duration);
    source.connect(combatCues.has(name) ? combatOutput : output);
    track(source);
    // Leave the first edge to a warning resolved later in the same gameplay frame.
    source.start(name === 'power-blast' || name.startsWith('bones-') ? now + .016 : now);
  }

  function track(source, envelope) {
    active.add(source);
    source.onended = () => {
      active.delete(source);
      source.disconnect();
      envelope?.disconnect();
    };
  }
  function silence() {
    terrainFoley?.stop();
    bossFoley?.stop();
    for (const source of active) source.stop();
    active.clear();
    if (combatOutput) {
      warningUntil = context.currentTime;
      combatOutput.gain.cancelScheduledValues(warningUntil);
      combatOutput.gain.setValueAtTime(1, warningUntil);
    }
  }
  function swing(when, bus = output) {
    const source = context.createBufferSource();
    source.buffer = bladeSwing;
    source.playbackRate.value = .97 + .06 * Math.random();
    source.connect(bus);
    track(source);
    source.start(when);
    return source;
  }
  function unlock(event) {
    if (!event.isTrusted || document.hidden) return;
    if (!mix.effects.enabled && !mix.music.enabled) return;
    try {
      if (!context) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        context = new Audio();
        output = mix.effects.output(context);
        combatOutput = context.createGain();
        combatOutput.connect(output);
        if (window.GrimTerrainFoley) terrainFoley = new window.GrimTerrainFoley(context, output);
        bladeSwing = makeBladeSwing(context);
        cueBuffers = new Map();
        // Initial autoplay blocking is normal. Only a loss after playback was
        // running can interrupt a live attempt. Returning focus never resumes it.
        let wasRunning = context.state === 'running';
        context.addEventListener('statechange', () => {
          const running = context.state === 'running';
          if (wasRunning && !running) {
            silence();
            mix.stopPreview();
            if (!document.hidden && (mix.effects.enabled || mix.music.enabled)) {
              document.dispatchEvent(new Event('grimaudiointerruption'));
            }
          }
          wasRunning = running;
          mix.score?.refresh();
        });
      }
      if (context.state !== 'running') context.resume().catch(() => {});
      mix.score?.refresh();
      if (bossChapter && mix.effects.enabled) bossAudio()?.prepare(bossChapter);
      return context;
    } catch { /* Gameplay can continue when device audio is unavailable. */ }
  }
  for (const event of ['pointerup', 'keydown', 'click']) document.addEventListener(event, unlock, true);
  function changeEffects(event) {
    if (!mix.effects.enabled) silence(); else unlock(event);
  }
  document.getElementById('mute-actions').addEventListener('change', changeEffects);
  document.getElementById('actions-volume').addEventListener('input', changeEffects);
  document.getElementById('mute-music').addEventListener('change', unlock);
  document.getElementById('music-volume').addEventListener('input', unlock);
  document.addEventListener('visibilitychange', () => { if (document.hidden) silence(); });
  window.GRIM_ACTION_AUDIO = {
    get context() { return context; },
    get terrain() {
      return playing && mix.effects.enabled && !document.hidden && context?.state === 'running' ? terrainFoley : null;
    },
    unlock,
    feedback,
    previewSwing: swing,
    setPlaying(value, ground = value) {
      playing = value;
      if (!value) silence();
      else if (!ground) terrainFoley?.stop();
    },
    prepareBoss(chapter) {
      bossChapter = chapter;
      if (chapter && mix.effects.enabled) return bossAudio()?.prepare(chapter);
      bossFoley?.prepare(null);
    },
    play(name, position = 0) {
      if (!playing || !mix.effects.enabled || document.hidden || context?.state !== 'running') return;
      if (phrases[name]) { feedback(name); return; }
      if (name === 'swing') {
        terrainFoley?.duck(bladeSwing.duration);
        swing(context.currentTime,combatOutput);
        return;
      }
      if (name.startsWith('guardian-')) {
        terrainFoley?.duck(.36);
        lowerCombatForWarning(.36);
        bossAudio()?.play(name.slice(9), position);
        return;
      }
      if (name.startsWith('vendor-')) {
        const id = name.slice(7);
        if (!vendorNotes[id]) return;
        if (!cueBuffers.has(name)) cueBuffers.set(name, makeVendorSound(context, id));
        const source = context.createBufferSource();
        source.buffer = cueBuffers.get(name);
        source.connect(output);
        track(source);
        source.start();
        return;
      }
      if(!voices[name])return;
      const [type, start, end, length, volume] = voices[name];
      terrainFoley?.duck(length);
      const oscillator = context.createOscillator(), envelope = context.createGain();
      const now = context.currentTime;
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(start, now);
      oscillator.frequency.exponentialRampToValueAtTime(end, now + length);
      envelope.gain.setValueAtTime(.0001, now);
      envelope.gain.exponentialRampToValueAtTime(volume, now + .005);
      envelope.gain.exponentialRampToValueAtTime(.0001, now + length);
      oscillator.connect(envelope);
      envelope.connect(output);
      track(oscillator, envelope);
      oscillator.start(now);
      oscillator.stop(now + length);
    }
  };
})();
