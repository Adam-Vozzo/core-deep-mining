// Hand-laid 64px diffuse tiles. Alpha holds light output, never opacity.
// Rebuild from the same seed on context restoration and in the offline file.
(function (G) {
  "use strict";
  const colors = {
    ivory: 0xdecfb1, ochre: 0xe59532, orange: 0xd46124, red: 0xa03930,
    steel: 0x657785, gunmetal: 0x3c4954, dark: 0x252e3a, black: 0x121822,
    metal: 0x909b9c, brass: 0xad783d, glass: 0x156a79, vent: 0x2c3943,
    grate: 0x44525b, hazard: 0xedac35, panel: 0x9a9e94, carbon: 0x242c33,
    solar: 0x304680, stripe: 0xd8c8a8, windows: 0x25303c, number: 0xe7dbc0,
    core: 0x293442, plasma: 0x8c60cd, copper: 0xad5c36,
    cyan: 0x6bf6ff, teal: 0x25cdcc, white: 0xfff4cf, amber: 0xffa538,
    violet: 0xc68aff, lampRed: 0xff3d24,
  };
  const names = Object.keys(colors);
  const letters = {
    C: ["01111","11000","11000","11000","11000","11000","01111"],
    O: ["01110","11011","11011","11011","11011","11011","01110"],
    R: ["11110","11011","11011","11110","11100","11010","11011"],
    E: ["11111","11000","11000","11110","11000","11000","11111"],
    0: ["01110","11011","11011","11011","11011","11011","01110"],
    1: ["00110","01110","10110","00110","00110","00110","01111"],
  };
  function tile(name) {
    let seed = 503 + names.indexOf(name);
    const rand = () => (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const data = new Uint8ClampedArray(64*64*4);
    const rect=(x,y,w,h,color,emission=0)=>{
      for(let j=Math.max(0,y);j<Math.min(64,y+h);j++) for(let i=Math.max(0,x);i<Math.min(64,x+w);i++) {
        const k=(i+64*j)*4;
        data[k]=color>>16; data[k+1]=color>>8&255; data[k+2]=color&255; data[k+3]=emission;
      }
    };
    const shade=(x,y,w,h,amount)=>{
      for(let j=y;j<Math.min(64,y+h);j++) for(let i=x;i<Math.min(64,x+w);i++) {
        const k=(i+64*j)*4;
        for(let n=0;n<3;n++) data[k+n]+=amount;
      }
    };
    const stamp=(text,x,y,w,h,ink)=>{
      for (const ch of text) {
        letters[ch].forEach((row,j)=>[...row].forEach((bit,i)=>{
          if(bit==="1") rect(x+i*w,y+j*h,w,h,ink);
        }));
        x+=6*w;
      }
    };
    const luminous = names.indexOf(name)>=names.indexOf("cyan");
    rect(0,0,64,64,colors[name],luminous ? 255 : 0);
    if(luminous) return data;
    if (name==="number") {
      rect(0,2,64,9,0xca501c);
      stamp("01",10,16,4,6,0x202831);
      rect(3,35,58,1,colors.ivory);
    } else if (name==="core") {
      rect(2,3,60,4,colors.orange); rect(2,56,60,4,colors.orange);
      stamp("CORE",9,10,2,6,colors.ivory);
      rect(8,29,48,2,colors.core);
    } else if (name==="glass") {
      for(let y=0;y<64;y++) for(let x=0;x<64;x++) {
        const r=x*.7+y;
        const f= .35+.85*(1-y/64)+(r>27&&r<46?.46:r>50&&r<53?.29:0);
        shade(x,y,1,1,(f-1)*96);
      }
      rect(4,4,56,1,0xa4f4ff,115);rect(6,7,20,1,0x69bace,95);
    } else if (name==="solar") {
      for(let y=0;y<64;y+=8) for(let x=0;x<64;x+=16){
        rect(x,y,16,1,0x0e1729);rect(x,y,1,8,0x9ea5c2);
        shade(x+1,y+2,15,6,Math.floor(rand()*30)-16);
        shade(x+1,y+4,15,1,17);
      }
    } else if (name==="hazard") {
      for(let y=0;y<64;y++) for(let x=-64;x<64;x+=20) rect(x+(y>>1),y,10,1,0x242428);
    } else if (name==="vent" || name==="grate" || name==="carbon") {
      const step = name==="vent"?8:4;
      for(let y=0;y<64;y+=step) {
        rect(0,y,64,step-2,0x101822);
        shade(0,y+step-1,64,1,33);
      }
      if(name!=="vent") for(let x=0;x<64;x+=6) rect(x,0,2,64,colors[name]);
    } else if(name==="windows") {
      for(let j=0;j<2;j++) for(let i=0;i<10;i++) {
        const x=i*6+3,y=j*28+8;
        rect(x,y,5,19,0x0c151e);
        rect(x+1,y+2,3,12,rand()<.7?0xbbebed:0xffbf68,rand()<.74?240:55);
      }
    } else {
      // Recessed joints, raised fasteners, service hatches and alignment marks.
      if(name==="stripe") {
        rect(0,12,64,20,colors.orange);rect(0,35,64,4,colors.ochre);
      }
      if(["panel","gunmetal","steel","dark","ivory","orange","ochre","metal"].includes(name)) {
        const seam=name==="ivory"?45:18;
        shade(1,seam,62,1,-50);shade(1,seam+1,62,1,22);
        shade(1,2,61,seam-2,-5);
        shade(9,6,11,3,-38);shade(9,10,7,1,33);
        for(const x of [4,58])for(const y of [4,58]){
          shade(x,y,2,2,-67);shade(x,y+2,2,1,38);
        }
        if(name==="panel" || name==="steel"){
          rect(37,26,20,23,0x35414b);rect(38,27,18,21,colors.steel);
          rect(41,29,12,3,colors.ochre);
          for(let y=35;y<45;y+=3)rect(41,y,11,2,0x232a2b);
        }
        if(name==="ivory" || name==="ochre") {
          rect(49,50,6,3,0x4f3d2e);rect(49,54,6,1,0x755c42);
        }
      }
    }
    // Dirt streaks stay attached to their panel. Keep the noise low enough
    // for tiny hardware to resolve at the wide end of the camera move.
    for(let i=0;i<38;i++){
      const x=rand()*60|0, y=rand()*60|0;
      shade(x,y,1+(rand()*3|0),2+(rand()*13|0),rand()*18-12);
    }
    for(let y=0;y<64;y++) for(let x=0;x<64;x++){
      const rim=Math.min(x,y,63-x,63-y), worn=rand();
      const edge=rim===0?-55:rim===1?(x<2||y<2?35:-20):rim===2?-7:0;
      shade(x,y,1,1,edge + (rand()-.52)*18 + (worn<.01?31:0));
      if(rim<3 && worn<.072) rect(x,y,1,1,0x928b79);
    }
    return data;
  }
  function atlas(){
    const pixels=new Uint8Array(64*64*4*names.length);
    names.forEach((name,i)=>pixels.set(tile(name),i*64*64*4));
    return pixels;
  }
  G.DockPaint = { names, atlas };
})(window.G);
