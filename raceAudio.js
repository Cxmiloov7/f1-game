// Síntesis en tiempo real. El reloj de audio sigue avanzando entre fotogramas.
export function createRaceAudio(ctx) {
  const clamp = x => Math.max(0, Math.min(1, x));
  const mix = ctx.createGain();
  const master = ctx.createGain();
  master.gain.value = 0;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -12;
  limiter.ratio.value = 6;
  limiter.attack.value = .004;
  limiter.release.value = .15;
  mix.connect(limiter).connect(master).connect(ctx.destination);
  function gain(output, value=0) {
    const g = ctx.createGain();
    g.gain.value = value;
    g.connect(output);
    return g;
  }
  function filter(output, type, frequency, q=.7) {
    const f=ctx.createBiquadFilter();
    f.type=type;
    f.frequency.value=frequency;
    f.Q.value=q;
    f.connect(output);
    return f;
  }
  function smooth(param, value, tau=.04) {
    param.setTargetAtTime(value,ctx.currentTime,tau);
  }

  // Un ciclo de cuatro tiempos dura dos vueltas. Las seis combustiones
  // producen la componente dominante a RPM / 20 Hz y sus armónicos.
  function engine(output, metallic) {
    const real=new Float32Array(97), imag=new Float32Array(97);
    for(let i=1;i<real.length;i++) {
      const strength=i%6===0 ? 1 : i%3===0 ? .42 : .095;
      const envelope=metallic ? Math.exp(-i/37)*Math.min(1,i/13) : Math.exp(-i/14);
      const phase=i*.7+Math.sin(i*3.72)*1.2;
      real[i]=Math.cos(phase)*strength*envelope;
      imag[i]=Math.sin(phase)*strength*envelope;
    }
    const oscillator=ctx.createOscillator();
    oscillator.setPeriodicWave(ctx.createPeriodicWave(real,imag));
    oscillator.frequency.value=3500/120;
    oscillator.connect(output);
    oscillator.start();
    return oscillator;
  }
  const noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
  const samples=noise.getChannelData(0);
  for(let i=0;i<samples.length;i++) samples[i]=2*Math.random()-1;
  function noiseBand(type,hz,q) {
    const level=gain(mix);
    const band=filter(level,type,hz,q);
    const source=ctx.createBufferSource();
    source.buffer=noise;
    source.loop=true;
    source.connect(band);
    source.start(0,Math.random());
    return {level:level.gain,frequency:band.frequency};
  }
  const motor=gain(mix,1);
  const exhaust=gain(motor), intake=gain(motor);
  const low=engine(filter(exhaust,'lowpass',2200),false);
  const high=engine(filter(intake,'highpass',650),true);
  const rumble=noiseBand('bandpass',350,.8);
  const wind=noiseBand('lowpass',1200,.65);
  const tire=noiseBand('bandpass',1100,5);
  const turbo=noiseBand('bandpass',2300,17);
  const hit=noiseBand('lowpass',520,1);
  const shift=noiseBand('bandpass',620,.9);
  // Variación de régimen para evitar un tono perfectamente estático.
  const flutter=ctx.createOscillator();
  flutter.frequency.value=13;
  const jitter=gain(low.detune,7);
  jitter.connect(high.detune);
  flutter.connect(jitter);
  flutter.start();

  const pan=ctx.createStereoPanner();
  pan.connect(mix);
  const rivalLevel=gain(pan);
  const rival=engine(filter(rivalLevel,'lowpass',1800),false);

  // Reflexiones cortas, diferentes para cada pared del túnel de Mónaco.
  const wet=gain(mix);
  for(const [seconds,side] of [[.064,-.7],[.103,.7]]) {
    const echo=ctx.createDelay(.25);
    echo.delayTime.value=seconds;
    const wall=ctx.createStereoPanner();
    wall.pan.value=side;
    wall.connect(wet);
    const damp=filter(wall,'lowpass',3400);
    motor.connect(echo).connect(damp);
    damp.connect(gain(echo,.36));
  }

  let lastGear=0, lastHit=-1, lastShift=-1;
  function burst(param, amount, duration) {
    const now=ctx.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(0,now);
    param.linearRampToValueAtTime(amount,now+.004);
    param.exponentialRampToValueAtTime(.0001,now+duration);
  }
  return {
    volume(on) { smooth(master.gain,on ? .55 : 0,.018); },
    reset() {
      lastGear=0;
      lastShift=lastHit=-1;
      for(const param of [hit.level,shift.level,motor.gain]){
        param.cancelScheduledValues(ctx.currentTime);
        smooth(param,param===motor.gain ? 1 : 0,.01);
      }
    },
    impact(speed) {
      if(speed<2 || ctx.currentTime-lastHit<.14) return;
      lastHit=ctx.currentTime;
      const force=clamp(speed/24);
      hit.frequency.setValueAtTime(440+1700*force,lastHit);
      hit.frequency.exponentialRampToValueAtTime(100,lastHit+.19);
      burst(hit.level,.35+force*1.25,.14+.22*force);
    },
    update({kmh,gear,throttle,brake,boost,slip,steer,meters,opponent,finished}) {
      const now=ctx.currentTime;
      const g=Number(gear)||0;
      const speed=finished ? 0 : clamp(kmh/310);
      const load=throttle && !brake && !finished ? 1 : 0;
      const band=clamp((kmh-40*(g-1))/40);
      const rpm=finished ? 3500 : gear==='R' ? 3500+Math.min(kmh,30)*170 :
        g>1 ? 9350+3050*band : 3500+8900*band*Number(g===1)+load*1100*(1-clamp(kmh/40));
      const shifting=g && lastGear && g!==lastGear && !finished && now-lastShift>.12;
      if(shifting) {
        lastShift=now;
        const up=g>lastGear;
        motor.gain.cancelScheduledValues(now);
        motor.gain.setValueAtTime(1,now);
        motor.gain.linearRampToValueAtTime(up ? .22 : .68,now+.013);
        motor.gain.linearRampToValueAtTime(1,now+.085);
        burst(shift.level,up ? .56 : .36,.105);
      }
      lastGear=g;
      const rev=rpm/12400;
      smooth(low.frequency,rpm/120,shifting ? .016 : .043);
      smooth(high.frequency,rpm/120,shifting ? .024 : .052);
      smooth(jitter.gain,5+17*(1-rev));
      smooth(exhaust.gain,.24+.14*rev+.23*load);
      smooth(intake.gain,.035+.15*rev+.24*load);
      smooth(rumble.frequency,190+rev*480);
      smooth(rumble.level,.12+.28*load);
      smooth(wind.level,.42*speed*speed,.15);
      smooth(turbo.frequency,1200+rev*2400+load*400,.12);
      smooth(turbo.level,(.07+load*.14+(boost ? .15 : 0))*rev,.09);
      const slide=finished ? 0 : clamp(Math.abs(slip)/7+Math.abs(steer)*speed*.7+(brake ? speed*.5 : 0));
      smooth(tire.frequency,930+slide*520);
      smooth(tire.level,slide*.5);
      smooth(wet.gain,meters>=1519 && meters<1886 ? .48 : 0,.12);
      smooth(rivalLevel.gain,opponent && !finished ? .19*clamp(1-opponent.distance/46)**2 : 0,.09);
      if(opponent) {
        const otherKmh=opponent.speed*3.6;
        const otherRpm=otherKmh<40 ? 3500+otherKmh*210 : 9200+(otherKmh%40)*75;
        smooth(rival.frequency,otherRpm/120,.07);
        smooth(pan.pan,Math.max(-1,Math.min(1,opponent.side)),.06);
      }
    }
  };
}
