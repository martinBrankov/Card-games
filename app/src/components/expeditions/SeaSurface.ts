import * as T from 'three';
import { islands } from './voyage';

/** The prototype's moving wave normals, shore foam and speed-dependent stern wake. */
export function seaSurface(shores = islands) {
    const uniforms = {
        keel: { value: 1 },
        t: { value: 0 },
        hull: { value: new T.Vector3() },
        velocity: { value: 0 },
        land: { value: shores.map(([x, z, r]) => new T.Vector3(x, z, r)) },
    };
    const material = new T.ShaderMaterial({
        uniforms,
        defines: { SHORE_COUNT: shores.length },
        transparent: shores.length === 0,
        side: T.DoubleSide,
        vertexShader: `
 uniform float t;varying vec3 wp;
 void main(){
 vec3 p=(modelMatrix*vec4(position,1.)).xyz;
 p.y+=.061*sin(1.63*p.x+p.z+t*1.61)+.052*sin(2.4*p.z-.65*p.x-t*1.87)+.026*sin(4.4*p.x+4.41*p.z+t*2.3);
 wp=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
        fragmentShader: `
 uniform float t,velocity,keel;uniform vec3 hull; varying vec3 wp;
 #if SHORE_COUNT > 0
 uniform vec3 land[SHORE_COUNT];
 #endif
 float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float n(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.0-2.0*u);return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);}
 float ripple(vec2 p){p*=vec2(1.,1.95);return .53*n(p+vec2(.36*t,-.6*t))+.29*n(p*2.63-vec2(.43*t,.6*t))+.135*n(p*6.2+t*.9)+.055*n(p*13.-t*1.5);}
 void main(){
 vec2 p=wp.xz;
 vec3 view=normalize(cameraPosition-wp);
 float dist=length(cameraPosition-wp),shore=200.;
 #if SHORE_COUNT > 0
 for(int i=0;i<SHORE_COUNT;i++){shore=min(shore,distance(p,land[i].xy)-land[i].z*.955);}
 #endif
 float nearWater=1.-smoothstep(-2.,12.,shore),w=ripple(p*1.32),fine=n(13.*p+vec2(t,-t));
 float patches=.62*n(p*.24)+.28*n(p*.77)+.1*n(p*3.);
 vec2 q=p*1.32;
 vec2 slope=vec2(ripple(q+vec2(.042,0.))-w,ripple(q+vec2(0.,.042))-w);
 slope+=vec2(.021*cos(p.x*1.63+p.y+t*1.61),.032*cos(p.y*2.4-.65*p.x-t*1.87));
 vec3 normal=normalize(vec3(-slope.x*3.,1.,-slope.y*2.2));
 vec3 refl=reflect(-view,normal);
 float f=pow(1.-clamp(dot(view,normal),.0,1.),3.);
 float lagoon=clamp(nearWater*.96+.78*smoothstep(.35,.8,patches)*smoothstep(.2,.8,view.y),0.,1.);
 vec3 col=mix(vec3(.006,.176,.315),vec3(.008,.67,.67),lagoon);
 col=mix(col,vec3(.14,.81,.7),nearWater*nearWater*.8);
 col*=.52+.81*w+.56*(patches-.46);
 col+=vec3(.12,.49,.59)*smoothstep(.58,.8,w)*.55;
 col+=vec3(.2,.77,.71)*smoothstep(.51,.68,fine)*lagoon*.115;
 col=mix(col,vec3(.27,.62,.86),f*.71);
 vec2 delta=p-hull.xy;vec2 d=vec2(dot(delta,vec2(cos(hull.z),sin(hull.z))),dot(delta,vec2(-sin(hull.z),cos(hull.z))));
 d/=keel;
 col*=.45+.55*smoothstep(.6,1.35,length((d+vec2(.3,0.))*vec2(.8,.33)));
 float glint=max(dot(refl,normalize(vec3(.25,.36,-.9))),0.);
 col+=vec3(1.,.79,.46)*(.37*pow(glint,25.)+4.2*pow(glint,340.)+6.*pow(glint,1250.));
 col+=vec3(.75,.95,1.)*smoothstep(.76,.88,w)*.48;
 float wake=1.-smoothstep(.06,.68+max(d.y,0.)*.095,abs(abs(d.x)-(.26+.25*(d.y+2.6))+(w-.5)*.8));
 wake*=smoothstep(-2.8,-1.3,d.y)*(1.-smoothstep(2.,11.,d.y))*(.44+.56*velocity);
 wake+=velocity*.68*(1.-smoothstep(.0,1.55,abs(d.x)))*smoothstep(1.,2.,d.y)*(1.-smoothstep(2.,9.,d.y));
 float beach=1.-smoothstep(.05,1.,abs(shore-.12-.27*sin(2.*t+shore*3.)+w*.6));
 float foam=(beach+wake)*(.48+.62*w)+.72*(w-.47)+.53*(fine-.49);
 col=mix(col,vec3(.87,1.,1.),smoothstep(.28,.92,foam));
 col=mix(col,vec3(.35,.73,.92),smoothstep(36.,165.,dist)*.92);
 gl_FragColor=vec4(col,1.);
 #if SHORE_COUNT == 0
 gl_FragColor.a=1.-smoothstep(163.,219.,length(p));
 #endif
 }`,
    });
    // Concentrate vertices near the hull and let the longest strips reach the horizon.
    const geometry = new T.PlaneGeometry(1, 1, 136, 136).rotateX(-Math.PI / 2);
    const position = geometry.attributes.position;
    const curve = (n: number) => n * (44 + n * n * 1660);
    for (let i = 0; i < position.count; i++) position.setXYZ(i, curve(position.getX(i)), 0, curve(position.getZ(i)));
    const mesh = new T.Mesh(geometry, material);
    mesh.frustumCulled = false;
    return { mesh, uniforms };
}
