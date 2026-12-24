// A small mesh vocabulary shared by the cutter and its berth. Face-local UVs
// let the artists use a different painted plate on either side of a seam.
(function (G) {
  "use strict";
  const tau = Math.PI * 2;
  const add = (a,b) => a.map((n,i) => n + b[i]);
  const sub = (a,b) => a.map((n,i) => n - b[i]);
  const mul = (v,s) => v.map(n => n*s);
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross = ([x,y,z],[a,b,c]) => [y*c-z*b,z*a-x*c,x*b-y*a];
  const unit = v => mul(v, 1/(Math.hypot(...v) || 1));
  const up = [0,1,0];
  const stride = 12;

  class Builder {
    constructor() {
      this.vertices = [];
      this.lights = [];
      this.parts = [{ tab: "station" }];
      this.anchors = {};
      this.index = 0;
      this.ship = false;
      this.offset = [0,0,0];
    }
    part(id, anchor, fitting = null) {
      const tab = this.ship ? "ship" : "station";
      this.anchors[fitting || id] = add(anchor,this.offset);
      this.index = this.parts.push({ tab, id, fitting }) - 1;
    }
    glow(p, radius, hex) {
      const c = parseInt(hex.slice(1),16);
      this.lights.push(...add(p,this.offset), radius, (c>>16)/255, (c>>8&255)/255, (c&255)/255, +this.ship);
    }
    face(points, mat, uv) {
      const material = G.DockPaint.names.indexOf(mat);
      if (material < 0) throw new Error("Unknown dock finish " + mat);
      const p = points.map(v=>add(v,this.offset));
      const edge = sub(p[1],p[0]);
      const normal = unit(cross(edge,sub(p[2],p[0])));
      if (!uv) {
        // Turn each plate into a UV island, with the first edge horizontal.
        const u = unit(edge), v = cross(normal,u);
        uv = p.map(q=>[dot(q,u),dot(q,v)]);
        for (let k=0;k<2;k++) {
          const axis = uv.map(t=>t[k]);
          const lo = Math.min(...axis), size = Math.max(...axis)-lo || 1;
          for (const t of uv) t[k]=(t[k]-lo)/size;
        }
      }
      const tint = .967 + .045 * Math.sin(dot(p[0],[37,131,43]));
      for (let i=2;i<p.length;i++) {
        for (const n of [0,i-1,i]) {
          this.vertices.push(...p[n], ...normal, ...uv[n], material, this.index, +this.ship, tint);
        }
      }
    }
    bridge(low, high, mat, closed = true) {
      const count = closed ? low.length : low.length-1;
      for (let i=0;i<count;i++) {
        const j = (i+1)%low.length;
        this.face([high[i],high[j],low[j],low[i]], mat);
      }
    }
    poly(outline, bottom, top, mat, inset=0) {
      const layer = y=>outline.map(([x,z])=>[x,y,z]);
      const base = layer(bottom);
      const lip = Math.min(inset, Math.abs(top-bottom)*.45);
      const wall = layer(top-lip);
      this.face(base,mat);
      this.bridge(base,wall,mat);
      if (!lip) return this.face(wall,mat);
      const cx=base.reduce((s,q)=>s+q[0],0)/base.length;
      const cz=base.reduce((s,q)=>s+q[2],0)/base.length;
      const cap = outline.map(([x,z],i)=>{
        const dir = d=>{
          const p = wall[(i+d+wall.length)%wall.length];
          return unit([p[0]-x,0,p[2]-z]);
        };
        const a=dir(-1), b=dir(1);
        const toCenter=unit([cx-x,0,cz-z]);
        const bisector=unit(add(a,b));
        const v=dot(bisector,toCenter)>0 ? bisector : toCenter;
        const d=Math.min(lip/Math.max(.4,Math.abs(dot(cross(a,up),v))),Math.hypot(cx-x,cz-z)*.65);
        return [x+d*v[0],top,z+d*v[2]];
      });
      this.bridge(wall,cap,mat);
      this.face(cap,mat);
    }
    box([x,y,z],[w,h,d],mat,yaw=0,bevel=0) {
      const c=Math.cos(yaw),s=Math.sin(yaw);
      const shape=[[-w,-d],[w,-d],[w,d],[-w,d]].map(([u,v])=>[x+(c*u+s*v)/2,z+(c*v-s*u)/2]);
      this.poly(shape,y-h/2,y+h/2,mat,Math.min(bevel,w*.42,d*.42));
    }
    tube(a,b,ra,rb,n,mat,end=mat) {
      const axis=unit(sub(b,a));
      const right=unit(cross(axis,Math.abs(axis[1])>.98 ? [0,0,1] : up));
      const forward=cross(axis,right);
      const circle = (p,r)=>Array.from({length:n},(_,i)=>{
        const angle=tau*(i+.5)/n;
        return add(p,add(mul(right,Math.cos(angle)*r),mul(forward,Math.sin(angle)*r)));
      });
      const low=circle(a,ra), high=circle(b,rb);
      if (ra && rb) this.bridge(low,high,mat);
      else {
        const rim=ra ? low : high;
        for (let i=0;i<n;i++) this.face([rim[i],rim[(i+1)%n],ra?b:a],mat);
      }
      if (end && ra) this.face(low,end);
      if (end && rb) this.face(high,end);
    }
    ring([x,y,z],outer,inner,h,n,mat,start=0,end=tau) {
      const arc=(r,height)=>Array.from({length:n+1},(_,i)=>{
        const a=start+(end-start)*i/n;
        return [x+Math.sin(a)*r,y+height,z+Math.cos(a)*r];
      });
      const a=arc(outer,-h/2), b=arc(outer,h/2), c=arc(inner,h/2), d=arc(inner,-h/2);
      this.bridge(a,b,mat,false);
      this.bridge(b,c,mat,false);
      this.bridge(c,d,mat,false);
      this.bridge(d,a,mat,false);
      if (Math.abs(end-start)<tau-1e-5) for(const i of [0,n]) this.face([a[i],b[i],c[i],d[i]],mat);
    }
  }

  function build(game) {
    const b = new Builder();
    G.StationMesh.build(b,game);
    b.ship = true;
    b.offset = [0,0,14];
    G.CutterMesh.build(b,game);
    return {vertices:new Float32Array(b.vertices), lights:new Float32Array(b.lights), parts:b.parts, anchors:b.anchors};
  }
  G.HangarMesh = { Builder, build, stride, add, sub, mul, dot, cross, unit };
})(window.G);
