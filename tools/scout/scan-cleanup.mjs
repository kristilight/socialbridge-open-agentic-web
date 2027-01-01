import {createCanvas} from "@napi-rs/canvas";

// A straight line of text concentrates its ink into fewer horizontal rows.
// Estimate the slope on a bounded sample, without using any expected words.
function slope(points,width,height){
  if(points.length<150)return 0;
  const bins=new Uint32Array(height+width+1);
  function score(angle){
    bins.fill(0);
    const k=Math.tan(angle*Math.PI/180);
    let sum=0;
    for(const pos of points){
      const row=Math.floor(pos/width)+Math.round((width/2-pos%width)*k+width/2);
      sum+=2*bins[row]+1;
      bins[row]++;
    }
    return sum;
  }
  let best=0;
  const baseline=score(0);
  let peak=baseline;
  for(let a=-10;a<=10;a++){
    const value=score(a);
    if(value>peak){best=a;peak=value;}
  }
  const coarse=best;
  for(let i=-4;i<=4;i++){
    const a=coarse+i/5,value=score(a);
    if(value>peak){best=a;peak=value;}
  }
  return peak>baseline*1.08?best:0;
}

export function cleanScan(canvas){
  const {width:w,height:h}=canvas;
  const ctx=canvas.getContext("2d");
  const frame=ctx.getImageData(0,0,w,h);
  const pixels=frame.data,stride=w+1;
  const sums=new Uint32Array(stride*(h+1));
  for(let y=0;y<h;y++){
    let sum=0;
    for(let x=0;x<w;x++){
      const i=4*(y*w+x);
      const gray=(77*pixels[i]+150*pixels[i+1]+29*pixels[i+2])>>8;
      pixels[i]=gray;
      sum+=gray;
      sums[(y+1)*stride+x+1]=sum+sums[y*stride+x+1];
    }
  }
  const radius=Math.max(12,Math.min(48,Math.round(Math.max(w,h)/40)));
  const points=[];
  let ink=0;
  for(let y=0;y<h;y++){
    const top=Math.max(0,y-radius),bottom=Math.min(h,y+radius+1);
    for(let x=0;x<w;x++){
      const left=Math.max(0,x-radius),right=Math.min(w,x+radius+1);
      const area=(right-left)*(bottom-top);
      const sum=sums[bottom*stride+right]-sums[bottom*stride+left]-sums[top*stride+right]+sums[top*stride+left];
      const pos=y*w+x,i=4*pos;
      const dark=pixels[i]+9<sum/area;
      if(dark){
        ink++;
        if(ink%7===0 && points.length<35000)points.push(pos);
      }
      pixels[i]=pixels[i+1]=pixels[i+2]=dark?0:255;
    }
  }
  if(ink<100 || ink>w*h*0.4)return null;
  const angle=slope(points,w,h);
  ctx.putImageData(frame,0,0);
  if(!angle)return {canvas,angle};
  const corrected=createCanvas(w,h);
  const out=corrected.getContext("2d");
  out.fillStyle="white";out.fillRect(0,0,w,h);
  out.translate(w/2,h/2);out.rotate(-angle*Math.PI/180);
  out.drawImage(canvas,-w/2,-h/2);
  return {canvas:corrected,angle};
}
