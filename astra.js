/* Astra — procedural mascot. All positions are in a 500-unit drawing space.
   Astra.draw(canvas, variant 0…3, seconds, {flat, x, y, react, cutout}) */
window.Astra = (() => {
const colors = [
 ['#1e1e25','#42434d','#b3b0c1','#f8f8ff','#e1e1e9','#bfc1cf','#9193a0','#1b1b20','#141417','#ffffff','#99999c'],
 ['#01472e','#078044','#b2fa75','#fffedf','#e8ffbf','#c5f6ad','#70d59b','#123a19','#03472e','#e1ffad','#93d351'],
 ['#3220b9','#7348fa','#f8a5fc','#fff8fe','#edddff','#e1b5fe','#9e83fb','#3d228a','#4020ae','#e1d3ff','#a887fa'],
 ['#d21c00','#ff5e02','#ffcf4f','#fff9ec','#ffe7ca','#ffb9b3','#fa8763','#492016','#c44100','#fff1d2','#ff9e4c']
]
const PI=Math.PI, tau=2*PI, sin=Math.sin, cos=Math.cos
function ease(t){t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)}
function hold(t,a,b,c,d){return ease((t-a)/(b-a))*(1-ease((t-c)/(d-c)))}
const frame=new Path2D('M128 0H372C454 0 500 46 500 128V372C500 454 454 500 372 500H128C46 500 0 454 0 372V128C0 46 46 0 128 0Z')
function draw(canvas,i,seconds,opt={}){
 const ctx=canvas.getContext('2d'), col=colors[i], flat=!!opt.flat
 const [top,mid,flare,white,body,low,shade,ink,bg,silk,ray]=col
 const time=(seconds%6+6)%6, p=tau*time/6, b=sin(p*2-i*.8)
 const gazeX=opt.x||0,gazeY=opt.y||0
 const reaction=opt.react||0
 const t=time-i*.17
 const a=Math.max(opt.idle?0:hold(t,.68,1.3,2.38,3.01),reaction)
 const rebound=opt.idle?0:hold(t,1.26,1.48,1.49,1.82)-.57*hold(t,2.82,3.08,3.09,3.42)
 const prepare=opt.idle?0:hold(t,.35,.64,.65,.95)
 const jump=hold(t,.64,1.14,1.15,1.6)+.54*hold(t,1.52,1.86,1.88,2.33)
 const glance=hold(t,3.62,3.92,4.52,4.96)
 const blink=hold(time,4.84-i*.31,4.93-i*.31,4.96-i*.31,5.09-i*.31)
 const swing=[-1,.17,1,-.28][i]
 const lean= swing*(a*33+rebound*8-prepare*9) + 4*sin(p+i) + gazeX*13 - 10*glance*swing
 const lift= 5*b+[5*a,21*jump+8*a,9*a,-19*a][i] - 11*prepare+reaction*6
 const tilt= swing*(a*12+rebound*4-prepare*3) + sin(p+i)*1.6 + gazeX*4
 const dx=lean*.49+gazeX*15+glance*(i===0?28:-12)
 const dy= -lift + gazeY*12+glance*4
 const breathing=1+b*.017+.046*prepare-.044*jump*(i===1?1:0)
 ctx.save()
 ctx.setTransform(canvas.width/500,0,0,canvas.height/500,0,0)
 ctx.clearRect(0,0,500,500)
 function gradient(g,stops){for(let j=0;j<stops.length;j++){let v=stops[j];Array.isArray(v)?g.addColorStop(...v):g.addColorStop(j/(stops.length-1),v)}return g}
 function lin(x,y,u,v,...stops){return gradient(ctx.createLinearGradient(x,y,u,v),stops)}
 function rad(x,y,r,...stops){return gradient(ctx.createRadialGradient(x,y,0,x,y,r),stops)}
 function fill(shape,c,alpha=1){ctx.globalAlpha=alpha;ctx.fillStyle=c;ctx.fill(shape);ctx.globalAlpha=1}
 function stroke(shape,c,w,alpha=1){ctx.globalAlpha=alpha;ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke(shape);ctx.globalAlpha=1}
 function wash(c,alpha=1){ctx.globalAlpha=alpha;ctx.fillStyle=c;ctx.fillRect(-120,-120,740,800);ctx.globalAlpha=1}
 function pool(x,y,w,h,c,alpha=1,angle=0){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(w,h);wash(rad(0,0,1,c,c+'00'),alpha);ctx.restore()}
 // Inner light wraps the moving silhouette.
 function edge(path,c,r,strength){
   for(let j=10;j>=1;j--)stroke(path,c,r*j/5,strength*(11-j)/55)
 }
 ctx.lineJoin='round';ctx.lineCap='round'
 if(!opt.cutout){
   ctx.clip(frame)
   wash(flat?bg:rad(250+dx,365+dy,400,flare,[.21,flare],[.64,mid],top))
   if(!flat){
    pool(250+dx,344+dy,234,302,white,.37+.12*a)
    pool(82,8,212,105,white,.095)
    pool(372,36,180,120,top,.34)
    pool(243,526,450,157,flare,.38)
   }
 }
 // Rear rays sway after the face. The two sheets transmit light independently.
 const delay=hold(t,.8,1.55,2.52,3.23)
 const spread=12*(delay+reaction*.6)+3*b
 for(let k=0;k<2;k++){
   ctx.save()
   ctx.translate(250+dx*.22,392+dy*.43)
   ctx.rotate((tilt*.3+swing*(delay-a)*11+sin(2*p-k)*1.5)*PI/180)
   ctx.scale(1+spread*.002,1+(.04*delay-.025*prepare+.01*b)*(1-k*.53))
   ctx.translate(-250,-392)
   let path=k===0?
    new Path2D('M 73 120 Q 62 103 78 115 C 209 247 291 247 422 115 Q 438 103 427 120 C 328 266 364 399 480 513 L 20 513 C 136 399 172 266 73 120Z'):
    new Path2D('M -4 246 Q -16 228 3 236 C 123 295 165 282 250 251 C 335 282 377 295 497 236 Q 516 228 504 246 C 396 335 379 424 458 528 L 42 528 C 121 424 104 335 -4 246Z')
   fill(path,flat?ray:lin(0,k?227:94,0,476,white,body,white,shade),flat?(k?.96:.81):k?.38:.31)
   if(!flat){
     ctx.clip(path)
     edge(path,lin(0,k?225:112,0,450,'#ffffff','#ffffff33','#ffffff00'),28,.86)
     stroke(path,'#ffffff',2.2,.25)
     pool(k?32:83,k?266:134,100,38,white,.32,.82)
     pool(k?468:417,k?266:134,100,38,white,.22,-.82)
     pool(251,352,184,179,white,.5)
   }
   ctx.restore()
 }
 // The spike bends from its base, with a lightly rounded tip.
 const tip=250+lean+(flat?8*swing:0), ty=Math.max(7,15-lift*.27+prepare*14)
 const h=391+dy*.68, l=h-tilt*1.35, r=h+tilt*1.35, m=250+dx*.58
 const star=new Path2D()
 star.moveTo(tip-4,ty+10);star.quadraticCurveTo(tip,ty-10,tip+4,ty+10)
 star.bezierCurveTo(tip+14,138+dy*.23,m+42,228+dy,m+94*breathing,279+dy)
 star.bezierCurveTo(m+145,330+dy,422,r-17,522,r-8)
 star.quadraticCurveTo(552,r+4,522,r+17)
 star.bezierCurveTo(400,r+34,m+142,472+dy,m+107,560)
 star.lineTo(m-107,560)
 star.bezierCurveTo(m-142,472+dy,100,l+34,-22,l+17)
 star.quadraticCurveTo(-52,l+4,-22,l-8)
 star.bezierCurveTo(78,l-17,m-145,330+dy,m-94*breathing,279+dy)
 star.bezierCurveTo(m-42,228+dy,tip-14,138+dy*.23,tip-4,ty+10)
 star.closePath()
 if(!flat && !opt.cutout){
   for(let j=1;j<=14;j++)stroke(star,white,j*8,.033*(1-j/17))
 }
 ctx.save()
 fill(star,flat?silk:lin(0,30,0,530,white,[.34,body],[.76,body],low))
 ctx.clip(star)
 if(!flat){
   pool(250+dx,363+dy,233,164,white,.61)
   pool(252+dx,515,211,91,low,.86)
   pool(28,l+30,178,49,shade,.54,.29)
   pool(466,r+45,157,68,shade,.48,-.38)
   pool(tip+21,123,53,230,shade,.57,(lean-18)/200)
   pool(tip-13,116,29,203,'#ffffff',.87,(lean+14)/200)
   pool(m-97,272+dy,128,45,'#ffffff',.94,-.83)
   pool(m+87,273+dy,160,40,low,.41,.8)
   edge(star,lin(0,50,0,520,'#ffffff','#ffffff','#ffffff','#ffffff44',shade),38,.75)
   stroke(star,'#ffffff',3,.37)
   pool(82,l-31,142,24,'#ffffff',.72,-.38)
   pool(441,r-22,109,24,'#ffffff',.44,.34)
 }
 ctx.restore()
 // Expressions are continuous contours, from an oval to either eyelid curve.
 ctx.save();ctx.translate(250+dx,381+dy+(flat?8:0));ctx.rotate((4+tilt)*PI/180)
 const look=10+tilt*.98-7*glance+gazeX*4
 for(let side of [-1,1]){
   const mood=(i===1 || i===3 || (i===2 && side===1))?a:0
   const squint=(side===1&&i===0)?a*.27:0
   const rx=24+20*mood-1.6*squint+blink*6
   const ry=(49*(1-mood)*(1-squint)+11*mood)*(1-.91*blink)
   const arc=(i===3?-1:1)*mood*33+blink*3
   ctx.save()
   ctx.translate(side*51,side*1.8)
   ctx.rotate((look-4-tilt+(i===0?-14*a:0))*(1-mood)*PI/180)
   let eye=new Path2D()
   for(let j=0;j<=88;j++){
     let u=cos(tau*j/88), v=sin(tau*j/88)
     const ang=1.27*u
     const thick=10*Math.sign(v)*Math.pow(Math.abs(v),.56)
     const ex=39*sin(ang)-thick*sin(ang)*Math.sign(arc)
     const ey=39*(.71-cos(ang))*Math.sign(arc)+thick*cos(ang)
     eye.lineTo(rx*u*(1-mood)+ex*mood,ry*v*(1-mood)+ey*mood+blink*3*(u*u-.45))
   }
   eye.closePath()
   fill(eye,flat?(i===0?'#0c0c0d':ink):lin(0,-50,0,53,ink,ink,i===2?'#6436c8':ink))
   if(!flat)stroke(eye,'#ffffff',1.5,.16)
   ctx.restore()
   if(i===3 && a>.01){
    ctx.save();ctx.translate(side*109,35);ctx.scale(a,a)
    if(!flat)pool(0,0,46,26,'#ff685c',.48*a)
    for(let n of [-8,8]){
      let mark=new Path2D();mark.moveTo(n+5,-6);mark.lineTo(n-5,7);stroke(mark,'#fa6954',7,a)
    }
    ctx.restore()
   }
 }
 ctx.restore()
 if(!flat&&!opt.cutout){
  edge(frame,lin(0,0,182,505,'#ffffff','#ffffff11','#ffffff04','#180d4a44'),14,.52)
  stroke(frame,lin(0,0,330,490,'#ffffffaa','#ffffff22','#ffffff55','#23124366'),3.2)
 }
 ctx.restore()
}
return {draw}
})()
