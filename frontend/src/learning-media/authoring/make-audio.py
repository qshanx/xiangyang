"""Offline macOS voices → normalized track and actual cue timings. No network."""
import argparse, hashlib, json, math, subprocess, wave
from pathlib import Path

def run(*args):
    subprocess.run(args, check=True, stdout=subprocess.DEVNULL)

def synthesize_local(beat, directory):
    key=hashlib.sha256((beat["voice"]+"|"+beat["text"]).encode()).hexdigest()[:16]
    wav=directory/(key+".wav")
    if not wav.exists():
        text=directory/(key+".txt"); text.write_text(beat["text"])
        aiff=directory/(key+".aiff")
        run("say","-v",beat["voice"],"-r","185" if beat["voice"]=="Tingting" else "145","-f",str(text),"-o",str(aiff))
        run("ffmpeg","-v","error","-y","-i",str(aiff),"-af","loudnorm=I=-17:TP=-2:LRA=7","-ar","48000","-ac","1","-c:a","pcm_s16le",str(wav))
        aiff.unlink()
    with wave.open(str(wav)) as f:
        frames=f.readframes(f.getnframes())
    if not frames: raise RuntimeError("Voice returned empty audio: "+beat["text"])
    return frames

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--output",required=True)
    args=parser.parse_args()
    out=Path(args.output); out.mkdir(parents=True,exist_ok=True)
    voices=out/"voices";voices.mkdir(exist_ok=True)
    data=json.loads(Path(__file__).with_name("unit1-scenes.json").read_text())
    for clip in data["clips"]:
        track=bytearray();timed=[]
        def append(beat,ending=False):
            audio=synthesize_local(beat,voices)
            start=round(len(track)/96)
            duration=round(len(audio)/96)
            hold=beat["pauseAfterMs"]
            timed.append(dict(**beat,startMs=start,durationMs=duration,endMs=start+duration+hold,ending=ending))
            track.extend(audio);track.extend(bytes(hold*96))
        # Initial moment to orient the viewer before speaking.
        track.extend(bytes(800*96))
        for beat in clip["beats"]: append(beat)
        clip["gateMs"]=round(len(track)/96)
        # The player pauses here. Explanation starts after a short visual breath.
        track.extend(bytes(400*96))
        for beat in clip["ending"]:append(beat,True)
        track.extend(bytes(1000*96))
        clip["durationMs"]=math.ceil(len(track)/96/1000*30)/30*1000
        clip["beats"]=timed
        del clip["ending"]
        directory=out/clip["id"];directory.mkdir(exist_ok=True)
        with wave.open(str(directory/"narration.wav"),"wb") as f:
            f.setnchannels(1);f.setsampwidth(2);f.setframerate(48000);f.writeframes(track)
        print(clip["id"],round(clip["durationMs"]/1000,1),"seconds",flush=True)
    (out/"timed-scenes.json").write_text(json.dumps(data,ensure_ascii=False,indent=2))
if __name__=="__main__":main()
