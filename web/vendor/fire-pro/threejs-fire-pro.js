import { BackSide as e, BoxGeometry as t, BufferAttribute as n, BufferGeometry as r, Color as i, CustomBlending as a, DataUtils as o, DepthTexture as s, ExternalTexture as c, FloatType as l, HalfFloatType as u, LineBasicMaterial as d, LineSegments as f, LinearFilter as p, Matrix4 as m, Mesh as h, NearestFilter as g, NodeMaterial as _, Object3D as v, OneFactor as y, OneMinusSrcAlphaFactor as b, PointLight as x, RedFormat as S, Vector2 as C, Vector3 as w, Vector4 as T } from "three/webgpu";
import { Box3 as ee, Color as te, Matrix4 as ne, Mesh as re, Object3D as ie, Vector3 as E } from "three";
import { sampler as ae, screenUV as oe, texture as se, texture3D as D, uniform as O, viewportDepthTexture as ce, wgsl as k, wgslFn as le } from "three/tsl";
import { ClusteredLighting as ue } from "three/addons/lighting/ClusteredLighting.js";
//#region src/engine/MeshSourceRasterizer.ts
var de = 2e6, fe = class e {
	rows = /* @__PURE__ */ new Map();
	static key(e, t) {
		return (e + 33554432) * 67108864 + t + 33554432;
	}
	get(t, n, r) {
		return this.rows.get(t)?.get(e.key(n, r));
	}
	set(t, n, r, i) {
		let a = this.rows.get(t);
		a || this.rows.set(t, a = /* @__PURE__ */ new Map()), a.set(e.key(n, r), i);
	}
	get size() {
		let e = 0;
		for (let t of this.rows.values()) e += t.size;
		return e;
	}
	*values() {
		for (let e of this.rows.values()) yield* e.values();
	}
}, pe = class {
	coverage = /* @__PURE__ */ new WeakMap();
	previous = [];
	result = {
		records: /* @__PURE__ */ new ArrayBuffer(48),
		count: 0
	};
	spacing;
	constructor(e) {
		this.spacing = [...e];
	}
	prepare(e) {
		let t = this.spacing, n = e.filter((e) => e.shape === "mesh");
		if (n.length === this.previous.length && n.every((e, t) => {
			let n = this.previous[t];
			return e.samples === n.samples && e.surfaceArea === n.surfaceArea && e.flame === n.flame && e.heatRate === n.heatRate && e.smokeRate === n.smokeRate && e.fuelRate === n.fuelRate && e.velocityResponse === n.velocityResponse && e.velocity.every((e, t) => e === n.velocity[t]);
		})) return this.result;
		let r = new fe(), i = (t[0] * t[1] + t[1] * t[2] + t[2] * t[0]) / 3, a = 0;
		for (let e of n) {
			if (!e.samples || !e.surfaceArea || e.surfaceArea <= 0) throw Error("Mesh sources require surface samples and a positive surface area.");
			if (a += e.samples.length * 8, a > de) throw Error("Mesh source sampling exceeds two million cell visits.");
			let n = this.coverage.get(e.samples), o = n?.cells;
			if (!o || n.area !== e.surfaceArea) {
				o = new fe();
				for (let n of e.samples) {
					let r = n.position.map((e, n) => e / t[n] - .5), a = r.map(Math.floor), s = r.map((e, t) => e - a[t]);
					for (let t = 0; t < 2; t++) for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
						let l = a[0] + c, u = a[1] + r, d = a[2] + t, f = (c ? s[0] : 1 - s[0]) * (r ? s[1] : 1 - s[1]) * (t ? s[2] : 1 - s[2]), p = n.weight * e.surfaceArea * f / i, m = o.get(l, u, d);
						m ? m.value += p : o.set(l, u, d, {
							x: l,
							y: u,
							z: d,
							value: p
						});
					}
				}
				this.coverage.set(e.samples, {
					area: e.surfaceArea,
					cells: o
				});
			}
			for (let t of o.values()) {
				let n = Math.min(1, t.value);
				if (n <= 0) continue;
				let i = r.get(t.x, t.y, t.z);
				i || (i = {
					x: t.x,
					y: t.y,
					z: t.z,
					flame: 0,
					heat: 0,
					smoke: 0,
					fuel: 0,
					motionX: 0,
					motionY: 0,
					motionZ: 0,
					response: 0
				}, r.set(t.x, t.y, t.z, i)), i.flame = Math.max(i.flame, e.flame * n), i.heat += e.heatRate * n, i.smoke += e.smokeRate * n, i.fuel += (e.fuelRate ?? 0) * n;
				let a = e.velocityResponse * n;
				i.motionX += e.velocity[0] * a, i.motionY += e.velocity[1] * a, i.motionZ += e.velocity[2] * a, i.response += a;
			}
		}
		let o = /* @__PURE__ */ new ArrayBuffer(Math.max(1, r.size + 1) * 48), s = new Int32Array(o), c = new Float32Array(o), l = 1;
		for (let e of r.values()) {
			let t = l * 12;
			s.set([
				e.x,
				e.y,
				e.z,
				0
			], t), c.set([
				e.flame,
				e.heat,
				e.smoke,
				e.fuel
			], t + 4), c.set([
				e.motionX,
				e.motionY,
				e.motionZ,
				e.response
			], t + 8), l++;
		}
		return this.previous = n.map((e) => ({
			...e,
			velocity: [...e.velocity]
		})), this.result = {
			records: o,
			count: r.size
		}, this.result;
	}
}, me = 5, he = 2, ge = 4294967295, _e = class {
	rasterizer;
	previous = [];
	version = -1;
	bricks = 0;
	coverage = (/* @__PURE__ */ new Uint32Array(1)).fill(ge);
	spacing;
	brickCells;
	constructor(e, t = 8) {
		this.brickCells = t, this.spacing = [...e], this.rasterizer = new pe(e);
	}
	prepare(e, t, n, r) {
		let i = e.reduce((e, t) => e + (t.sources?.filter((e) => e.shape !== "mesh").length ?? 0), 0), a = new Float32Array(Math.max(1, e.length * me + i * he) * 4), o = e.length * me, s = [];
		return e.forEach((e, t) => {
			let n = e.sources?.filter((e) => e.shape !== "mesh") ?? [];
			a.set([
				...e.vector,
				e.strength,
				...e.center,
				[
					"wind",
					"turbulence",
					"vortex",
					"radial"
				].indexOf(e.type),
				e.scale,
				e.lift,
				e.inward,
				0,
				o,
				n.length,
				+!!e.sources?.some((e) => e.shape === "mesh"),
				e.sources === void 0 ? 0 : 1
			], t * me * 4);
			let r, i = (e, t) => {
				r = r ? {
					lo: r.lo.map((t, n) => Math.min(t, e[n])),
					hi: r.hi.map((e, n) => Math.max(e, t[n]))
				} : {
					lo: e,
					hi: t
				};
			};
			for (let e of n) {
				a.set([
					...e.position,
					e.shape === "box" ? 3 : 1,
					...e.size,
					0
				], o * 4), o += he;
				let t = e.size.map((e) => Math.max(e, .03));
				i(e.position.map((e, n) => e - t[n]), e.position.map((e, n) => e + t[n]));
			}
			for (let t of e.sources ?? []) {
				if (t.shape !== "mesh" || !t.samples?.length) continue;
				let e = [
					Infinity,
					Infinity,
					Infinity
				], n = [
					-Infinity,
					-Infinity,
					-Infinity
				];
				for (let { position: r } of t.samples) for (let t = 0; t < 3; t++) e[t] = Math.min(e[t], r[t] - this.spacing[t]), n[t] = Math.max(n[t], r[t] + this.spacing[t]);
				i(e, n);
			}
			s.push(e.sources === void 0 ? void 0 : r ?? {
				lo: [
					0,
					0,
					0
				],
				hi: [
					-1,
					-1,
					-1
				]
			});
		}), {
			data: a,
			reach: s,
			coverage: this.prepareCoverage(e, t, n, r)
		};
	}
	prepareCoverage(e, t, n, r) {
		let i = e.flatMap((e, t) => (e.sources ?? []).filter((e) => e.shape === "mesh").map((e) => ({
			index: t,
			source: e
		})));
		if (n === this.version && t === this.bricks && i.length === this.previous.length && i.every((e, t) => {
			let n = this.previous[t];
			return e.index === n.index && e.source.samples === n.source.samples && e.source.surfaceArea === n.source.surfaceArea;
		})) return this.coverage;
		this.previous = i, this.version = n, this.bricks = t;
		let a = 1 + Math.ceil(this.brickCells ** 3 / 32), o = this.brickCells - 1, s = Math.log2(this.brickCells), c = /* @__PURE__ */ new Map();
		for (let { index: e, source: t } of i) {
			let { records: n, count: i } = this.rasterizer.prepare([{
				...t,
				flame: 1
			}]), l = new Int32Array(n);
			for (let t = 1; t <= i; t++) {
				let n = [
					0,
					1,
					2
				].map((e) => l[t * 12 + e]), i = r(n.map((e) => e >> s));
				if (i < 0) continue;
				let u = c.get(i);
				u || c.set(i, u = /* @__PURE__ */ new Map());
				let d = u.get(e);
				d || u.set(e, d = new Uint32Array(a - 1));
				let f = ((n[2] & o) * this.brickCells + (n[1] & o)) * this.brickCells + (n[0] & o);
				d[f >> 5] |= 1 << (f & 31) >>> 0;
			}
		}
		let l = t;
		for (let e of c.values()) l += 1 + e.size * a;
		let u = new Uint32Array(Math.max(1, l)).fill(ge, 0, t), d = t;
		for (let [e, t] of c) {
			u[e] = d, u[d++] = t.size;
			for (let [e, n] of t) u[d++] = e, u.set(n, d), d += n.length;
		}
		return this.coverage = u, u;
	}
}, ve = class {
	queue;
	previous = /* @__PURE__ */ new WeakMap();
	constructor(e) {
		this.queue = e;
	}
	write(e, t) {
		let n = ArrayBuffer.isView(t) ? new Uint8Array(t.buffer, t.byteOffset, t.byteLength) : new Uint8Array(t), r = this.previous.get(e);
		return r?.length === n.length && n.every((e, t) => e === r[t]) ? !1 : (this.queue.writeBuffer(e, 0, n), this.previous.set(e, n.slice()), !0);
	}
}, ye = /* @__PURE__ */ new WeakMap();
function A(e, t, n, r = "simulation") {
	let i = ye.get(e);
	if (!i) return t.beginComputePass(n);
	let a, o = /* @__PURE__ */ new Map(), s = (e) => {
		let s = a.label || n.label || "Compute kernel", c = t.beginComputePass({
			...n,
			label: s,
			timestampWrites: i.timestamps(s, r)
		});
		c.setPipeline(a);
		for (let [e, { group: t, offsets: n }] of o) c.setBindGroup(e, t, n);
		e(c), c.end();
	};
	return {
		setPipeline(e) {
			a = e;
		},
		setBindGroup(e, t, n = [], r = 0, i) {
			let a = Array.from(n);
			o.set(e, {
				group: t,
				offsets: a.slice(r, i === void 0 ? void 0 : r + i)
			});
		},
		dispatchWorkgroups(e, t = 1, n = 1) {
			s((r) => r.dispatchWorkgroups(e, t, n));
		},
		dispatchWorkgroupsIndirect(e, t) {
			s((n) => n.dispatchWorkgroupsIndirect(e, t));
		},
		end() {}
	};
}
//#endregion
//#region src/engine/fuel.ts
var be = {
	enabled: !1,
	ignitionHeat: .5,
	burnRate: 4
}, xe = [
	"smoke",
	"heat",
	"expansion"
], Se = {
	lifespan: 1.2,
	smokeRate: 2,
	heatRate: 4,
	expansionRate: 1,
	ramps: {
		smoke: [
			[0, 0],
			[.2, 1],
			[.5, 0],
			[1, 0]
		],
		heat: [
			[0, 0],
			[.2, 1],
			[1, 1]
		],
		expansion: [
			[0, 0],
			[.5, 0],
			[.75, 1],
			[1, 1]
		]
	}
};
function Ce(e, t) {
	let n = (e, t) => {
		if (!Number.isFinite(t) || !Number.isFinite(Math.fround(t))) throw Error(`${e} must be finite in f32.`);
		return Math.fround(t);
	}, r = n("Flame timestep", t), i = n("Flame lifespan", e.lifespan);
	if (r <= 0 || i <= 0) throw Error("Flame timestep and lifespan must be positive in f32.");
	n("Lifetime decrement", r / i);
	let a = n("Smoke rate", e.smokeRate), o = n("Heat rate", e.heatRate), s = n("Expansion rate", e.expansionRate);
	if (a < 0 || o < 0) throw Error("Smoke and heat rates must be nonnegative.");
	for (let e of [
		a,
		o,
		s
	]) n("Integrated flame output", e * i);
	let c = /* @__PURE__ */ new ArrayBuffer(48), l = new Float32Array(c), u = new Uint32Array(c, 32, 4);
	l.set([
		r,
		i,
		a,
		o,
		s,
		0,
		0,
		0
	]);
	let d = new Float32Array(xe.length * 8 * 2);
	return xe.forEach((t, r) => {
		let i = e.ramps?.[t];
		if (!Array.isArray(i) || i.length < 2 || i.length > 8) throw Error(`${t} ramp needs 2–8 knots.`);
		let a = -1;
		i.forEach((e, o) => {
			if (!Array.isArray(e) || e.length !== 2) throw Error(`${t} ramp needs [lifetime,response] pairs.`);
			let s = n(`${t} lifetime`, e[0]), c = n(`${t} response`, e[1]);
			if (s < 0 || s > 1 || c < 0 || c > 1 || s <= a) throw Error(`${t} knots must increase in f32 with coordinates in [0,1].`);
			if (o === 0 && s !== 0 || o === i.length - 1 && s !== 1) throw Error(`${t} ramp must span lifetime 0–1.`);
			d.set([s, c], (r * 8 + o) * 2), a = s;
		}), u[r] = i.length;
	}), {
		uniform: c,
		ramps: d
	};
}
//#endregion
//#region src/engine/shaders/fluid-advection.wgsl?raw
var we = "// Shared MAC velocity sampling, RK2 traces, and packed donor addresses.\r\n// Assembled with the other fluid modules by ShaderSources.ts.\r\n// MAC velocity sampling and cached RK2 traces\r\n// Bricks without a slot hold still air, and nothing lies below the ground.\r\nfn cellVelocity(p: vec3i) -> vec3f {\r\n  return loadCell(velocity, p, u.velocityGrid.xyz).xyz;\r\n}\r\n\r\n// Velocity components live on each cell's positive faces (a staggered MAC grid).\r\nfn velocityComponentAt(position: vec3f, component: u32) -> f32 {\r\n  let spacing = u.velocityGrid.xyz;\r\n  var faceOffset = vec3f(0);\r\n  faceOffset[component] = .5 * spacing[component];\r\n  return sampleAt(velocity, position - faceOffset, spacing)[component];\r\n}\r\n\r\nfn velocityAt(position: vec3f) -> vec3f {\r\n  return vec3f(velocityComponentAt(position, 0u),\r\n    velocityComponentAt(position, 1u),\r\n    velocityComponentAt(position, 2u));\r\n}\r\n\r\n// At a MAC face its normal component is already stored in this cell. Reuse it;\r\n// only the two tangential components need interpolation. Work in cell coordinates\r\n// so constructing these exact half-cell offsets does not round through world space.\r\nfn velocityOnFace(id: vec3i, component: u32, originalVelocity: vec3f) -> vec3f {\r\n  var facePosition = vec3f(id) + .5;\r\n  facePosition[component] += .5;\r\n  if component == 0u {\r\n    return vec3f(originalVelocity.x,\r\n      sampleCells(velocity, facePosition - vec3f(0, .5, 0), u.velocityGrid.xyz).y,\r\n      sampleCells(velocity, facePosition - vec3f(0, 0, .5), u.velocityGrid.xyz).z);\r\n  }\r\n  if component == 1u {\r\n    return vec3f(sampleCells(velocity, facePosition - vec3f(.5, 0, 0), u.velocityGrid.xyz).x,\r\n      originalVelocity.y, sampleCells(velocity,\r\n        facePosition - vec3f(0, 0, .5),\r\n        u.velocityGrid.xyz).z);\r\n  }\r\n  return vec3f(sampleCells(velocity, facePosition - vec3f(.5, 0, 0), u.velocityGrid.xyz).x,\r\n    sampleCells(velocity,\r\n      facePosition - vec3f(0, .5, 0),\r\n      u.velocityGrid.xyz).y, originalVelocity.z);\r\n}\r\n\r\n// A cell's RK2 traces over one step from its center: back to its donors, and forward for\r\n// the MacCormack reverse sample. Both start from the velocity at the center, sampled when\r\n// first needed.\r\nstruct CellTrace {\r\n  position: vec3f,\r\n  velocity: vec3f,\r\n  velocitySampled: bool\r\n};\r\n\r\nfn cellTrace(id: vec3i) -> CellTrace {\r\n  return CellTrace(center(id), vec3f(0), false);\r\n}\r\n\r\nfn traceVelocity(trace: ptr<function, CellTrace>) -> vec3f {\r\n  if !(*trace).velocitySampled {\r\n    (*trace).velocity = velocityAt((*trace).position);\r\n    (*trace).velocitySampled = true;\r\n  }\r\n  return (*trace).velocity;\r\n}\r\n\r\nfn traceBack(trace: ptr<function, CellTrace>) -> vec3f {\r\n  let centerVelocity = traceVelocity(trace);\r\n  return (*trace).position - u.grid.w * velocityAt((*trace).position - .5 * u.grid.w * centerVelocity);\r\n}\r\n\r\nfn traceForward(trace: ptr<function, CellTrace>) -> vec3f {\r\n  let centerVelocity = traceVelocity(trace);\r\n  return (*trace).position + u.grid.w * velocityAt((*trace).position + .5 * u.grid.w * centerVelocity);\r\n}\r\n\r\n// Where a backward trace landed: the base cell of its trilinear sample, whose donors bound\r\n// the correction. The advection kernels store it as an offset from the cell that traced,\r\n// `bits` bits an axis, so the corrections need not trace back again. Past that range they\r\n// store noDonor(bits), and the correction traces again.\r\n// Velocity u16: [15: retrace][14..10: Z][9..5: Y][4..0: X]. X/Y faces share\r\n// one u32; the Z face uses the next u32. Offsets are biased signed integers.\r\nconst VELOCITY_DONOR_BITS: u32 = 5u;\r\nfn noDonor(bits: u32) -> u32 {\r\n  return 1u << (3u * bits);\r\n}\r\n\r\nfn packDonor(offset: vec3i, bits: u32) -> u32 {\r\n  let biased = offset + (1 << (bits - 1u));\r\n  if any(biased < vec3i(0)) || any(biased >= vec3i(1 << bits)) {\r\n    return noDonor(bits);\r\n  }\r\n  let b = vec3u(biased);\r\n  return b.x | (b.y << bits) | (b.z << (2u * bits));\r\n}\r\n\r\nfn unpackDonor(word: u32, bits: u32) -> vec3i {\r\n  let axes = vec3u(word, word >> bits, word >> (2u * bits)) & vec3u((1u << bits) - 1u);\r\n  return vec3i(axes) - (1 << (bits - 1u));\r\n}\r\n", Te = "// Deterministic slot allocation, neighbor records, collider masks, and dispatch lists.\r\n// Assembled with the other fluid modules by ShaderSources.ts.\r\n// A brick holds a slot while it computes: when occupied cells request it for their\r\n// stencil/motion halo, or an emitter requests it. Mesh emitters retain a full-brick\r\n// margin. A slot given this step starts as still, empty\r\n// air, and its apron does not copy its neighbors until they next write: for that step its\r\n// entry is marked fresh (tiles.wgsl), and samples reaching its apron read cell by cell.\r\n// Bricks of closing tiles give up their slots, and every brick of a held tile computes.\r\n// Flags: bit 0 makes every brick compute, bit 1 treats every brick as computing last\r\n// step, so all others are zeroed.\r\n@group(0) @binding(41) var<storage, read_write> activeBricks: array<atomic<u32>>;\r\n@group(0) @binding(43) var<storage, read_write> dispatchArgs: array<u32>;\r\n// Each brick id's page, or -1, which the allocator keeps; it publishes them with whether\r\n// each brick computes as the directory's entries (tiles.wgsl).\r\n@group(0) @binding(45) var<storage, read_write> pagesOut: array<i32>;\r\n@group(0) @binding(69) var entriesOut: texture_storage_2d<r32sint, write>;\r\n// A stack of free slots: `free` counts them, and `failures` counts the slots the pool\r\n// could not grant since the host last read it.\r\n@group(0) @binding(46) var<storage, read_write> freeSlots: array<u32>;\r\nstruct PoolState {\r\n  free: atomic<i32>,\r\n  failures: atomic<u32>,\r\n  reserved: vec2u\r\n};\r\n\r\n@group(0) @binding(47) var<storage, read_write> poolState: PoolState;\r\n// Bricks whose slots are zeroed this step: a count, then each brick id and its page.\r\n// FRESH_SLOT marks a slot just allocated, whose apron is zeroed too.\r\n@group(0) @binding(48) var<storage, read_write> zeroBricks: array<atomic<u32>>;\r\nconst FRESH_SLOT: u32 = 0x80000000u;\r\n// Slots are freed and taken in brick id order (tile slot, then brick), so a run hands out\r\n// the same slots every time: filtered samples round a little differently in different\r\n// slots. Each block of bricks counts the slots its bricks free and request. A block's\r\n// first ranks are the sums of the counts before it.\r\nconst RANK_BLOCK: u32 = 256u;\r\n@group(0) @binding(57) var<storage, read_write> blockRanks: array<vec2u>;\r\nvar<workgroup> rankScan: array<vec2u, 256>;\r\n// Brick state: bit 0 computes, 2 computed last step, 3 frees its slot, 4 requests one;\r\n// bits 8 to 15 and 16 to 23 rank the free and the request in its block.\r\nconst BRICK_FREES: u32 = 8u;\r\nconst BRICK_REQUESTS: u32 = 16u;\r\nfn brickCount() -> u32 {\r\n  return u32(u.bricks.x);\r\n}\r\n\r\nfn rankBlocks() -> u32 {\r\n  return (brickCount() + RANK_BLOCK - 1u) / RANK_BLOCK;\r\n}\r\n\r\nstruct WorkgroupScan {\r\n  before: vec2u,\r\n  total: vec2u\r\n};\r\n\r\n// The sum of `value` over the lanes before this one, and over all of them. Every lane of\r\n// a 256-lane workgroup must call it.\r\nfn scanWorkgroup(value: vec2u, lane: u32) -> WorkgroupScan {\r\n  rankScan[lane] = value;\r\n  workgroupBarrier();\r\n  for (var offset = 1u; offset < RANK_BLOCK; offset <<= 1u) {\r\n    var sum = rankScan[lane];\r\n    if lane >= offset {\r\n      sum += rankScan[lane - offset];\r\n    }\r\n    workgroupBarrier();\r\n    rankScan[lane] = sum;\r\n    workgroupBarrier();\r\n  }\r\n  let total = rankScan[RANK_BLOCK - 1u];\r\n  let result = WorkgroupScan(rankScan[lane] - value, total);\r\n  workgroupBarrier();\r\n  return result;\r\n}\r\n\r\n// A brick's rank among the frees (x) or requests (y) of the step.\r\nfn brickRank(index: u32, state: u32) -> vec2u {\r\n  return vec2u((state >> 8u) & 255u, (state >> 16u) & 255u) + blocksBefore(index / RANK_BLOCK);\r\n}\r\n\r\n// The frees (x) and requests (y) of the blocks before `block`; of them all at rankBlocks().\r\nfn blocksBefore(block: u32) -> vec2u {\r\n  var sum = vec2u(0);\r\n  for (var i = 0u; i < block; i++) {\r\n    sum += blockRanks[i];\r\n  }\r\n  return sum;\r\n}\r\n\r\n// Source coverage with the same stencil/motion margin used for occupied cells.\r\nfn sourceNear(b: vec3i) -> bool {\r\n  let size = f32(1u << u32(u.pool.w)) * u.fieldGrid.xyz;\r\n  let lo = vec3f(b) * size;\r\n  let hi = (vec3f(b) + 1.0) * size;\r\n  let list = tileList(EMITTERS);\r\n  for (var i = 0u; i < list.y; i++) {\r\n    let e = emitters[tileLists[list.x + i]];\r\n    if e.position.w < .5 {\r\n      continue;\r\n    }\r\n    let motion = abs(e.velocity.xyz) + abs(e.velocity.w);\r\n    let pad = min(size, 2.0 * u.velocityGrid.xyz + motion * u.grid.w);\r\n    let extent = max(e.size.xyz, vec3f(.03)) + pad;\r\n    if all(e.position.xyz + extent > lo) && all(e.position.xyz - extent < hi) {\r\n      return true;\r\n    }\r\n  }\r\n  return false;\r\n}\r\n\r\nfn zeroBrick(id: u32, payload: u32) {\r\n  let i = atomicAdd(&zeroBricks[0], 1u);\r\n  atomicStore(&zeroBricks[1u + 2u * i], id);\r\n  atomicStore(&zeroBricks[2u + 2u * i], payload);\r\n}\r\n\r\n// The page of free-list slot `slot` (pool.wgsl).\r\nfn slotPage(slot: u32) -> i32 {\r\n  let row = u32(u.pool.x);\r\n  let rows = u32(u.pool.y);\r\n  return i32((slot % row) | (((slot / row) % rows) << 8u) | ((slot / (row * rows)) << 16u));\r\n}\r\n\r\n// Free slots the voxel budget holds back: the bottom of the stack.\r\nfn heldSlots() -> i32 {\r\n  return i32(u.pool.z);\r\n}\r\n\r\n// Decides each brick's state, and ranks the slots bricks free and request.\r\n@compute @workgroup_size(256)\r\nfn buildBricks(\r\n  @builtin(global_invocation_id) gid: vec3u,\r\n  @builtin(local_invocation_index) lane: u32,\r\n  @builtin(workgroup_id) group: vec3u\r\n) {\r\n  let index = gid.x;\r\n  var state = 0u;\r\n  if index < brickCount() && tileRecord(index >> 6u).w != 0 {\r\n    enterBrick(index, false);\r\n    let b = home.brick;\r\n    let open = tileRecord(index >> 6u).w != 2;\r\n    var listed = false;\r\n    for (var z = -1; z <= 1 && open && !listed; z++) {\r\n      for (var y = -1; y <= 1 && !listed; y++) {\r\n        for (var x = -1; x <= 1 && !listed; x++) {\r\n          let neighbor = brickId(b + vec3i(x, y, z));\r\n          if neighbor < 0 {\r\n            continue;\r\n          }\r\n          let toward = neighborIndex(-vec3i(x, y, z));\r\n          listed = ((atomicLoad(&activity[neighbor]) >> 3u) & (1u << toward)) != 0u || meshTable(neighbor) >= 0;\r\n        }\r\n      }\r\n    }\r\n    if open && !listed {\r\n      listed = sourceNear(b);\r\n    }\r\n    let page = pagesOut[index];\r\n    let wasListed = (brickState[index] & 1u) != 0u;\r\n    state = u32(listed) | (u32(wasListed) << 2u);\r\n    if !listed && page >= 0 {\r\n      state |= BRICK_FREES;\r\n    }\r\n    if listed && page < 0 {\r\n      state |= BRICK_REQUESTS;\r\n    }\r\n  }\r\n  let ranks = scanWorkgroup(vec2u(u32((state & BRICK_FREES) != 0u), u32((state & BRICK_REQUESTS) != 0u)),\r\n    lane);\r\n  if lane == 0u {\r\n    blockRanks[group.x] = ranks.total;\r\n  }\r\n  if index < brickCount() {\r\n    brickState[index] = state | (ranks.before.x << 8u) | (ranks.before.y << 16u);\r\n  }\r\n}\r\n\r\n// Bricks that stop computing push their slots onto the stack in brick order, and are\r\n// zeroed: their interior, and the aprons of the bricks before them.\r\n@compute @workgroup_size(64)\r\nfn freeBricks(@builtin(global_invocation_id) gid: vec3u) {\r\n  let index = gid.x;\r\n  if index >= brickCount() {\r\n    return;\r\n  }\r\n  let state = brickState[index];\r\n  if (state & BRICK_FREES) == 0u {\r\n    return;\r\n  }\r\n  let page = pagesOut[index];\r\n  freeSlots[u32(atomicLoad(&poolState.free)) + brickRank(index, state).x] = pageSlot(page);\r\n  if (state & 4u) != 0u {\r\n    zeroBrick(index, u32(page));\r\n  }\r\n  pagesOut[index] = -1;\r\n}\r\n\r\n// Gives the bricks that compute slots from the top of the stack in brick order, then lists\r\n// them and the fresh slots to zero. Requests past the free slots, down to the held-back\r\n// ones, fail, and those bricks do not compute.\r\n@compute @workgroup_size(64)\r\nfn allocateBricks(@builtin(global_invocation_id) gid: vec3u) {\r\n  let index = gid.x;\r\n  if index >= brickCount() {\r\n    return;\r\n  }\r\n  let state = brickState[index];\r\n  let listed = (state & 1u) != 0u;\r\n  var page = pagesOut[index];\r\n  var fresh = false;\r\n  if (state & BRICK_REQUESTS) != 0u {\r\n    let freed = i32(blocksBefore(rankBlocks()).x);\r\n    let top = atomicLoad(&poolState.free) + freed - i32(brickRank(index, state).y);\r\n    if top > heldSlots() {\r\n      page = slotPage(freeSlots[u32(top - 1)]);\r\n      pagesOut[index] = page;\r\n      zeroBrick(index, u32(page) | FRESH_SLOT);\r\n      fresh = true;\r\n    }\r\n  }\r\n  if page >= 0 {\r\n    atomicStore(&activeBricks[atomicAdd(&activeBricks[0], 1u) + 1u], index);\r\n  }\r\n  brickState[index] = u32(page >= 0);\r\n  let entry = select(-1, page | select(0, FRESH_ENTRY, fresh), page >= 0);\r\n  textureStore(entriesOut, vec2u(index & 63u, index >> 6u), vec4i(entry, 0, 0, 0));\r\n  // This step's evolution records content and expansion afresh. A brick whose last\r\n  // evolution produced expansion may still hold it.\r\n  let flags = atomicLoad(&activity[index]);\r\n  atomicStore(&activity[index], select(0u, MAY_EXPAND, (flags & EXPANDS) != 0u));\r\n}\r\n\r\n// Each slotted brick's record: 27 neighbor entries and the pressure-unknown flag.\r\n@group(0) @binding(67) var recordsOut: texture_storage_2d<rgba32sint, write>;\r\n@compute @workgroup_size(64)\r\nfn linkBricks(@builtin(global_invocation_id) gid: vec3u) {\r\n  let index = gid.x;\r\n  if index >= brickCount() || entryById(index) < 0 {\r\n    return;\r\n  }\r\n  enterBrick(index, false);\r\n  var words: array<i32, 28>;\r\n  for (var k = 0u; k < 27u; k++) {\r\n    let d = vec3i(i32(k % 3u), i32((k / 3u) % 3u), i32(k / 9u)) - 1;\r\n    let neighbor = brickId(home.brick + d);\r\n    words[k] = select(-1, entryById(u32(max(neighbor, 0))), neighbor >= 0);\r\n  }\r\n  // Whether every velocity cell of the brick is a pressure unknown (pressure.wgsl\r\n  // activeCell): it and its negative neighbors compute, those below the ground aside.\r\n  var unknowns = 1;\r\n  for (var k = 0u; k < 8u; k++) {\r\n    let d = -vec3i(vec3u(k, k >> 1u, k >> 2u) & vec3u(1u));\r\n    if u.counts.w > .5 && home.brick.y + d.y < 0 {\r\n      continue;\r\n    }\r\n    if words[neighborIndex(d)] < 0 {\r\n      unknowns = 0;\r\n    }\r\n  }\r\n  words[BRICK_PRESSURE_FLAG] = unknowns;\r\n  let row = index >> 6u;\r\n  let column = (index & 63u) * BRICK_RECORD_TEXELS;\r\n  for (var t = 0u; t < 7u; t++) {\r\n    let k = t * 4u;\r\n    textureStore(recordsOut,\r\n      vec2u(column + t, row),\r\n      vec4i(words[k], words[k + 1u], words[k + 2u], words[k + 3u]));\r\n  }\r\n}\r\n\r\n// Draws the colliders into the solids (solids.wgsl) of the bricks given slots this step,\r\n// from the zeroed list, or of every brick with a slot when `u.counts.x` is set, after the\r\n// colliders changed. A workgroup per brick, a word of 32 cells per lane and pass.\r\n@group(0) @binding(72) var<storage, read_write> solidsOut: array<u32>;\r\nfn insideCollider(c: Collider, cell: vec3i) -> bool {\r\n  let kind = u32(c.center.w);\r\n  if kind == 2u {\r\n    let q = cell - c.lo.xyz;\r\n    if any(q < vec3i(0)) || any(q >= c.size.xyz) {\r\n      return false;\r\n    }\r\n    let index = u32((q.z * c.size.y + q.y) * c.size.x + q.x);\r\n    return ((colliderMasks[u32(c.lo.w) + (index >> 5u)] >> (index & 31u)) & 1u) != 0u;\r\n  }\r\n  let w = (vec3f(cell) + .5) * u.fieldGrid.xyz;\r\n  let d = abs((transpose(c.axes) * (w - c.center.xyz)) / c.extent.xyz);\r\n  if kind == 1u {\r\n    return all(d < vec3f(1));\r\n  }\r\n  return dot(d, d) < 1.0;\r\n}\r\n\r\n@compute @workgroup_size(64)\r\nfn buildSolids(@builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_index) lane: u32) {\r\n  var id: u32;\r\n  var page: i32;\r\n  if u.counts.x > .5 {\r\n    id = group.x + group.y * BRICK_LIST_SPLIT;\r\n    if id >= brickCount() {\r\n      return;\r\n    }\r\n    page = entryPage(entryById(id));\r\n  } else {\r\n    let index = listedBrick(group);\r\n    if index >= zeroList[0] {\r\n      return;\r\n    }\r\n    id = zeroList[1u + 2u * index];\r\n    let payload = zeroList[2u + 2u * index];\r\n    if (payload & FRESH_SLOT) == 0u {\r\n      return;\r\n    }\r\n    page = i32(payload & 0xffffffu);\r\n  }\r\n  if page < 0 {\r\n    return;\r\n  }\r\n  enterBrick(id, false);\r\n  let shift = u32(u.pool.w);\r\n  let side = 1u << shift;\r\n  let words = 1u << (3u * shift - 5u);\r\n  let first = poolSlot(page, u.pool.xy) * words;\r\n  let origin = home.brick * i32(side);\r\n  let list = tileList(COLLIDERS);\r\n  for (var word = lane; word < words; word += 64u) {\r\n    var bits = 0u;\r\n    for (var k = 0u; k < 32u; k++) {\r\n      let bit = word * 32u + k;\r\n      let cell = origin + vec3i(vec3u(bit & (side - 1u),\r\n          (bit >> shift) & (side - 1u),\r\n          bit >> (2u * shift)));\r\n      for (var i = 0u; i < list.y; i++) {\r\n        if insideCollider(colliders[tileLists[list.x + i]], cell) {\r\n          bits |= 1u << k;\r\n          break;\r\n        }\r\n      }\r\n    }\r\n    solidsOut[first + word] = bits;\r\n  }\r\n}\r\n\r\nfn writeDispatch(offset: u32, tiles: u32, count: u32) {\r\n  dispatchArgs[offset] = tiles;\r\n  dispatchArgs[offset + 1u] = min(count, BRICK_LIST_SPLIT);\r\n  dispatchArgs[offset + 2u] = (count + BRICK_LIST_SPLIT - 1u) / BRICK_LIST_SPLIT;\r\n}\r\n\r\n// Commits the step's frees and grants to the stack, then writes indirect dispatch sizes:\r\n// active bricks for 8x4x4 and 8x8x4 velocity kernels and 8x4x4 field kernels, then\r\n// zeroed bricks for velocity and field kernels.\r\n@compute @workgroup_size(1)\r\nfn finishBricks() {\r\n  let totals = blocksBefore(rankBlocks());\r\n  let free = atomicLoad(&poolState.free) + i32(totals.x);\r\n  let granted = min(i32(totals.y), max(free - heldSlots(), 0));\r\n  atomicStore(&poolState.free, free - granted);\r\n  atomicAdd(&poolState.failures, totals.y - u32(granted));\r\n  for (var i = 0u; i < rankBlocks(); i++) {\r\n    blockRanks[i] = vec2u(0);\r\n  }\r\n  let listed = atomicLoad(&activeBricks[0]);\r\n  let zeroed = atomicLoad(&zeroBricks[0]);\r\n  let side = 1u << u32(u.velocityGrid.w);\r\n  let velocityTiles = max(1u, side / 8u) * max(1u, side / 4u) * max(1u, side / 4u);\r\n  let tallTiles = max(1u, side / 8u) * max(1u, side / 8u) * max(1u, side / 4u);\r\n  let fieldTiles = (1u << (3u * u32(u.pool.w))) / 128u;\r\n  writeDispatch(0u, velocityTiles, listed);\r\n  writeDispatch(3u, tallTiles, listed);\r\n  writeDispatch(6u, fieldTiles, listed);\r\n  // Independent 64-lane chunks include the coarse smoke cache's apron.\r\n  let smokeEdge = (1u << u32(u.noise.w)) + 1u;\r\n  writeDispatch(36u, (smokeEdge * smokeEdge * smokeEdge + 63u) / 64u, listed);\r\n  writeDispatch(9u, velocityTiles, zeroed);\r\n  writeDispatch(12u, fieldTiles, zeroed);\r\n  // For the pressure levels in each brick's slot (pressure.wgsl): a workgroup per listed\r\n  // brick, per zeroed brick, and per eight listed bricks.\r\n  writeDispatch(15u, 1u, listed);\r\n  writeDispatch(18u, 1u, zeroed);\r\n  writeDispatch(21u, 1u, (listed + 7u) / 8u);\r\n  // 64-lane chunks for each possible coarse slot level. The 2³ level uses octets.\r\n  for (var level = 1u; level < 5u; level++) {\r\n    let shift = u32(u.velocityGrid.w) - min(level, u32(u.velocityGrid.w));\r\n    let cells = 1u << (3u * shift);\r\n    writeDispatch(24u + (level - 1u) * 3u, max(1u, cells / 64u), listed);\r\n  }\r\n}\r\n", Ee = "// Shared fluid records, resource bindings, and numerical helpers.\r\n// Assembled with the other fluid modules by ShaderSources.ts.\r\n// Specialized at pipeline creation: disabled scalar kernels omit correction work.\r\noverride SCALAR_MACCORMACK: bool = true;\r\n// 0.1% of one authored scalar unit. A joint smoke, heat and fuel floor clears numerical\r\n// tails without cutting active flames or preventing weak sources accumulating.\r\nconst DORMANT_CUTOFF: f32 = 0.001;\r\nfn clearDormant(v: vec4f, injected: bool) -> vec4f {\r\n  if !injected && v.z == 0.0 && all(v.xyw < vec3f(DORMANT_CUTOFF)) {\r\n    return vec4f(0);\r\n  }\r\n  return v;\r\n}\r\n\r\n// Host records and resource bindings\r\n// All host-visible records use vec4 slots: no implicit vec3 padding.\r\n// The grids are lattices of world space: cell `c` of a grid with cell size `s` spans\r\n// `c * s` to `(c + 1) * s` meters. Velocity and pressure may use a coarser grid than the\r\n// flame, heat, smoke and fuel fields. `grid` is the grid a kernel writes; the other two\r\n// name both grids.\r\nstruct Params {\r\n  grid: vec4f, // cell size in meters, dt\r\n  forces: vec4f, // buoyancy, cooling, smoke weight, velocity damping\r\n  dynamics: vec4f, // dissipation, vorticity, content cutoff, lifetime known to be zero\r\n  noise: vec4f, // time, seed, smoke divisor, log2 smoke cells per brick\r\n  counts: vec4f, // solids of every brick (buildSolids), colliders, mesh source records, ground\r\n  velocityGrid: vec4f, // velocity and pressure cell size, log2 velocity cells per brick\r\n  fieldGrid: vec4f, // flame, heat, smoke and fuel cell size\r\n  pool: vec4f, // slots per row and rows per layer of the brick pools (pool.wgsl), held-back slots, log2 of the field brick size\r\n  bricks: vec4f, // brick ids (tile slots * 64)\r\n  fuel: vec4f, // ignition heat, burn rate (1/s), fuel enabled, predictor borrowed by rendering\r\n};\r\n\r\nstruct Emitter {\r\n  position: vec4f,\r\n  size: vec4f,\r\n  rates: vec4f,\r\n  velocity: vec4f,\r\n  variation: vec4f, // Perlin period (meters), strength, fuel rate, reserved\r\n};\r\n\r\n// A collider in world space. `center.w` is its kind: 0 an ellipsoid of radii `extent`, 1 a\r\n// box of half extents `extent` along the columns of `axes`, 2 mesh occupancy of `size`\r\n// lattice cells from cell `lo`, whose first word in `colliderMasks` is `lo.w`.\r\nstruct Collider {\r\n  center: vec4f,\r\n  extent: vec4f,\r\n  axes: mat3x3f,\r\n  lo: vec4i,\r\n  size: vec4i\r\n};\r\n\r\nstruct MeshSource {\r\n  cell: vec4i,\r\n  scalar: vec4f,\r\n  motion: vec4f\r\n}; // cell: lattice cell\r\n@group(0) @binding(0) var<uniform> u: Params;\r\n@group(0) @binding(1) var velocity: texture_3d<f32>;\r\n// Scalar channels: X smoke, Y heat, Z remaining flame lifetime, W fuel.\r\n// With coarse smoke, X stages source production; smokeDensity owns the density.\r\n@group(0) @binding(2) var fields: texture_3d<f32>;\r\n// Per-pass input: velocity predictor for correction, scalar predictor for\r\n// evolution, or curl XYZ / magnitude W for forces (FluidSimulation.step).\r\n@group(0) @binding(3) var auxiliary: texture_3d<f32>;\r\n@group(0) @binding(6) var outputVector: texture_storage_3d<rgba16float, write>;\r\n@group(0) @binding(8) var linearSampler: sampler;\r\n@group(0) @binding(9) var<storage, read> emitters: array<Emitter>;\r\n@group(0) @binding(10) var<storage, read> colliders: array<Collider>;\r\n@group(0) @binding(11) var turbulenceNoise: texture_3d<f32>;\r\n@group(0) @binding(12) var repeatSampler: sampler;\r\n@group(0) @binding(15) var expansionRate: texture_3d<f32>;\r\n@group(0) @binding(16) var outputExpansion: texture_storage_3d<r16float, write>;\r\n@group(0) @binding(19) var outputVelocityMax: texture_storage_3d<rgba16float, write>;\r\n@group(0) @binding(20) var velocityMin: texture_3d<f32>;\r\n@group(0) @binding(21) var velocityMax: texture_3d<f32>;\r\n@group(0) @binding(22) var<uniform> flameParams: FlameParams;\r\n@group(0) @binding(23) var<storage, read> flameKnots: array<vec2f>;\r\n// Mesh colliders' occupancy, one bit per lattice cell, with each mask word-aligned.\r\n@group(0) @binding(25) var<storage, read> colliderMasks: array<u32>;\r\n// Mesh emission by brick: each brick id's table, or -1, then the tables, which hold each\r\n// field cell's record in `meshSources` (0 for none).\r\n@group(0) @binding(26) var<storage, read> meshTables: array<i32>;\r\n@group(0) @binding(27) var<storage, read> meshSources: array<MeshSource>;\r\n// What reaches each tile slot: 8 words a tile, the first index and count of its emitters,\r\n// forces and colliders in the rest of the array, which lists their indices.\r\n@group(0) @binding(70) var<storage, read> tileLists: array<u32>;\r\nconst EMITTERS: u32 = 0u;\r\nconst FORCES: u32 = 1u;\r\nconst COLLIDERS: u32 = 2u;\r\n// The home tile's list of `kind`: its first index and count.\r\nfn tileList(kind: u32) -> vec2u {\r\n  let header = u32(home.tile) * 8u + kind * 2u;\r\n  return vec2u(tileLists[header], tileLists[header + 1u]);\r\n}\r\n\r\n@group(0) @binding(29) var outputVelocityMin: texture_storage_3d<rgba16float, write>;\r\n// Where each cell's backward trace landed (packDonor). Velocity correction finishes\r\n// before scalar advection starts, so both reuse one compact pool with no aprons.\r\n// Scalars store four words of packed half bounds. Velocity\r\n// packs its three u16 donors into two texels' X words in either pool format.\r\n@group(0) @binding(5) var donorCells: texture_3d<u32>;\r\n@group(0) @binding(13) var outputScalarDonors: texture_storage_3d<rgba32uint, write>;\r\n// The active bricks this dispatch covers. Every 3D field and velocity texture is a brick\r\n// pool (pool.wgsl), whose slots the tile directory finds (tiles.wgsl).\r\n@group(0) @binding(37) var<storage, read> brickList: array<u32>;\r\n// Rounds to half precision toward zero, as storing to a half-float texture does on Apple\r\n// GPUs: values that skip a texture between kernels keep the same precision.\r\nfn truncateHalf(v: vec4f) -> vec4f {\r\n  // Below 2^-14 halves are subnormal, multiples of 2^-24; above, ten mantissa bits remain.\r\n  let subnormal = trunc(v * 16777216.0) / 16777216.0;\r\n  let normal = bitcast<vec4f>(bitcast<vec4u>(v) & vec4u(0xffffe000u));\r\n  return select(normal, subnormal, abs(v) < vec4f(6.103515625e-5));\r\n}\r\n", De = "// Content flags and motion support that keep sparse bricks active.\r\n// Assembled with the other fluid modules by ShaderSources.ts.\r\n// Content tracking and sparse brick allocation\r\n// Cells that still hold flame, smoke or fuel above the cutoff. Their bricks\r\n// request padding from the occupied cells, not the entire brick. Their tiles stay\r\n// with a tile of margin. Each\r\n// workgroup reduces first, so the global atomics see one update per group.\r\n// Flags per brick: CONTENT, this step's evolution found content; EXPANDS, it produced a\r\n// nonzero expansion rate; MAY_EXPAND, the brick's slot may still hold one, so evolution\r\n// stores it even where it is zero.\r\nconst CONTENT: u32 = 1u;\r\nconst EXPANDS: u32 = 2u;\r\nconst MAY_EXPAND: u32 = 4u;\r\n// Bits 3..29 request one of the 27 neighboring bricks (including self).\r\n// The flags of every brick id; then per tile slot the bricks this step found content in,\r\n// for the host's tile directory and the renderer's boxes: bits x, 4 + y and 8 + z for a\r\n// brick at (x, y, z) in its tile.\r\n@group(0) @binding(36) var<storage, read_write> activity: array<atomic<u32>>;\r\n// Workgroup memory starts zeroed.\r\nvar<workgroup> groupBusy: atomic<u32>;\r\nvar<workgroup> groupExpands: atomic<u32>;\r\nfn holdsContent(f: vec4f) -> bool {\r\n  return max(max(select(f.x, 0.0, coarseSmoke()), f.z), f.w) > u.dynamics.z;\r\n}\r\n\r\n// Two velocity cells cover local interpolation/derivative stencils. Add a step of\r\n// motion, up to the previous full-brick margin. The pressure solve uses the same\r\n// open boundary, now closer to the material. No field value or cutoff is changed.\r\nfn contentSupport(id: vec3i, velocity: vec3f) -> u32 {\r\n  let ratio = u.velocityGrid.xyz / u.grid.xyz;\r\n  let side = vec3f(f32(brickSize()));\r\n  let local = vec3f(id & vec3i(vec3u(side) - 1u)) + .5;\r\n  let pad = min(side, max(vec3f(2), vec3f(2) * ratio) + abs(velocity) * u.grid.w / u.grid.xyz);\r\n  let low = local < pad;\r\n  let high = local + pad >= side;\r\n  let row = 2u | select(0u, 1u, low.x) | select(0u, 4u, high.x);\r\n  let plane = (row << 3u) | select(0u, row, low.y) | select(0u, row << 6u, high.y);\r\n  return (plane << 9u) | select(0u, plane, low.z) | select(0u, plane << 18u, high.z);\r\n}\r\n\r\n// Every lane of the workgroup must call this, listed or not; a workgroup lies inside\r\n// one brick. Lanes that produced a nonzero expansion rate called noteExpansion first.\r\nfn recordContent(brick: u32, listed: bool, support: u32, lane: u32) {\r\n  if support != 0u {\r\n    atomicOr(&groupBusy, support);\r\n  }\r\n  workgroupBarrier();\r\n  if !listed || lane != 0u {\r\n    return;\r\n  }\r\n  var flags = 0u;\r\n  if atomicLoad(&groupBusy) != 0u {\r\n    flags = CONTENT | (atomicLoad(&groupBusy) << 3u);\r\n    let local = brick & 63u;\r\n    let bits = (1u << (local & 3u)) | (16u << ((local >> 2u) & 3u)) | (256u << (local >> 4u));\r\n    atomicOr(&activity[brickCount() + (brick >> 6u)], bits);\r\n  }\r\n  if atomicLoad(&groupExpands) != 0u {\r\n    flags |= EXPANDS;\r\n  }\r\n  if flags != 0u {\r\n    atomicOr(&activity[brick], flags);\r\n  }\r\n}\r\n\r\nfn noteExpansion() {\r\n  atomicStore(&groupExpands, 1u);\r\n}\r\n\r\n// Whether the cell's brick may hold a nonzero expansion rate from an earlier step. Where\r\n// it holds none, storing a zero rate would change nothing.\r\nfn mayExpand(brick: u32) -> bool {\r\n  return (atomicLoad(&activity[brick]) & MAY_EXPAND) != 0u;\r\n}\r\n", Oe = "// Corrected scalar evolution: emission, combustion, cooling, dissipation, and expansion.\r\n// Assembled with the other fluid modules by ShaderSources.ts.\r\nstruct FieldEvolution {\r\n  value: vec4f,\r\n  expansion: f32,\r\n  injected: bool\r\n};\r\n\r\nfn evolvedFields(id: vec3i, trace: ptr<function, CellTrace>) -> FieldEvolution {\r\n  let position = center(id);\r\n  if solidAt(position) {\r\n    return FieldEvolution(vec4f(0), 0, false);\r\n  }\r\n  // The corrected scalars, rounded to half precision as the field textures held them.\r\n  let transported = truncateHalf(correctedScalars(id, trace));\r\n  let timeStep = u.grid.w;\r\n  var lifetime = transported.z;\r\n  var sourceProducts = vec2f(0);\r\n  var injectedFuel = 0.0;\r\n  let list = tileList(EMITTERS);\r\n  for (var i = 0u; i < list.y; i++) {\r\n    let e = emitters[tileLists[list.x + i]];\r\n    let weight = emitterWeight(e, position);\r\n    if weight == 0.0 {\r\n      continue;\r\n    }\r\n    let variation = burstVariation(e, position); // heat, remaining lifetime\r\n    // Max replenishment is a prescribed lifetime, not fuel concentration.\r\n    lifetime = max(lifetime, e.rates.x * weight * variation.y);\r\n    sourceProducts += vec2f(e.rates.z, e.rates.y * variation.x) * weight * timeStep;\r\n    injectedFuel += e.variation.z * weight * timeStep;\r\n  }\r\n  let mesh = meshSourceAt(position);\r\n  lifetime = max(lifetime, mesh.scalar.x);\r\n  sourceProducts += vec2f(mesh.scalar.z, mesh.scalar.y) * timeStep;\r\n  injectedFuel += mesh.scalar.w * timeStep;\r\n  // Fuel in a voxel hot enough to ignite it is flame: its amount, up to 1, is the flame's\r\n  // lifetime, as an emitter's flame setting is, and the flame produces heat, smoke and\r\n  // expansion. It burns away at the burn rate, and the gas expands as it burns: the\r\n  // expansion rate for each unit of fuel burned a second. Without fuel, sources add none.\r\n  var remaining = 0.0;\r\n  var burned = 0.0;\r\n  if u.fuel.z > .5 {\r\n    remaining = transported.w + injectedFuel;\r\n    if transported.y + sourceProducts.y >= u.fuel.x {\r\n      lifetime = max(lifetime, min(remaining, 1.0));\r\n      let unburned = remaining * exp(-u.fuel.y * timeStep);\r\n      burned = remaining - unburned;\r\n      remaining = unburned;\r\n    }\r\n  }\r\n  let flame = evaluateFlame(clamp(lifetime, 0.0, 1.0));\r\n  let expansion = flame.products.z + flameParams.extra.x * burned / timeStep;\r\n  let losses = vec2f(u.dynamics.x, u.forces.y);\r\n  // Symmetric exponential loss around this step's additive outputs. Exact\r\n  // piecewise-linear flame integrals carry no extra dt.\r\n  let densityAndHeat = transported.xy * exp(-losses * timeStep) + (sourceProducts + flame.products.xy) * exp(-losses * timeStep * .5);\r\n  return FieldEvolution(vec4f(max(densityAndHeat, vec2f(0)), flame.lifetime, remaining),\r\n    expansion,\r\n    any(sourceProducts > vec2f(0)) || lifetime > transported.z || injectedFuel > 0.0);\r\n}\r\n\r\n@compute @workgroup_size(8, 4, 4)\r\nfn evolveFields(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_id) local: vec3u,\r\n  @builtin(local_invocation_index) lane: u32) {\r\n  let cell = listedCell(group, local, vec3u(8, 4, 4));\r\n  var support = 0u;\r\n  if cell.listed {\r\n    var trace = cellTrace(cell.id);\r\n    let result = evolvedFields(cell.id, &trace);\r\n    let value = clearDormant(result.value, result.injected);\r\n    storeVector(cell.id, value);\r\n    if result.expansion != 0.0 {\r\n      noteExpansion();\r\n    }\r\n    if result.expansion != 0.0 || mayExpand(cell.brick) {\r\n      storeExpansion(cell.id, result.expansion);\r\n    }\r\n    if holdsContent(value) {\r\n      support = contentSupport(cell.id, traceVelocity(&trace));\r\n    }\r\n  }\r\n  recordContent(cell.brick, cell.listed, support, lane);\r\n}\r\n", ke = "// Curl, source/external forces, divergence, and pressure projection.\r\n// Assembled with the other fluid modules by ShaderSources.ts.\r\nfn curlNoise(p: vec3f) -> vec3f {\r\n  let rotation = mat3x3f(vec3f(.36, -.8, .48), vec3f(.48, .6, .64), vec3f(-.8, 0, .6));\r\n  return transpose(rotation) * textureSampleLevel(turbulenceNoise,\r\n    repeatSampler,\r\n    rotation * p / 16.0,\r\n    0).xyz;\r\n}\r\n\r\nfn curlMagnitude(p: vec3i) -> f32 {\r\n  return load(auxiliary, p).w;\r\n}\r\n\r\nfn enforceFaces(input: vec3f, w: vec3f) -> vec3f {\r\n  let cell = u.grid.xyz;\r\n  if solidAt(w) {\r\n    return vec3f(0);\r\n  }\r\n  var v = input;\r\n  if solidAt(w + vec3f(cell.x, 0, 0)) {\r\n    v.x = 0;\r\n  }\r\n  if solidAt(w + vec3f(0, cell.y, 0)) {\r\n    v.y = 0;\r\n  }\r\n  if solidAt(w + vec3f(0, 0, cell.z)) {\r\n    v.z = 0;\r\n  }\r\n  return v;\r\n}\r\n\r\n// Curl, external forces, divergence, and pressure projection\r\n// Curl uses only off-axis derivatives of centered MAC components. Their source\r\n// cells fit in a one-cell halo: share 360 velocity loads across 128 cells instead\r\n// of reconstructing six centered vectors independently in every invocation.\r\n// Keep f32 values and the original arithmetic order, including the .5 average.\r\nvar<workgroup> curlTile: array<vec4f, 360>;\r\nfn curlCentered(p: vec3u, component: u32) -> f32 {\r\n  var before = p;\r\n  before[component] -= 1u;\r\n  let a = curlTile[(p.z * 6u + p.y) * 10u + p.x][component];\r\n  let b = curlTile[(before.z * 6u + before.y) * 10u + before.x][component];\r\n  return .5 * (a + b);\r\n}\r\n\r\n@compute @workgroup_size(8, 4, 4)\r\nfn computeCurl(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_id) local: vec3u,\r\n  @builtin(local_invocation_index) lane: u32) {\r\n  let cell = listedCell(group, local, vec3u(8, 4, 4));\r\n  if cell.listed {\r\n    let first = cell.id - vec3i(local) - 1;\r\n    for (var i = lane; i < 360u; i += 128u) {\r\n      let offset = vec3i(vec3u(i % 10u, (i / 10u) % 6u, i / 60u));\r\n      curlTile[i] = load(velocity, first + offset);\r\n    }\r\n  }\r\n  workgroupBarrier();\r\n  if !cell.listed || !cell.interior {\r\n    return;\r\n  }\r\n  let p = local + 1u;\r\n  let h = .5 / u.grid.xyz;\r\n  let x = vec3u(1, 0, 0);\r\n  let y = vec3u(0, 1, 0);\r\n  let z = vec3u(0, 0, 1);\r\n  let dx = vec2f(curlCentered(p + x, 1u) - curlCentered(p - x, 1u),\r\n    curlCentered(p + x, 2u) - curlCentered(p - x, 2u)) * h.x;\r\n  let dy = vec2f(curlCentered(p + y, 0u) - curlCentered(p - y, 0u),\r\n    curlCentered(p + y, 2u) - curlCentered(p - y, 2u)) * h.y;\r\n  let dz = vec2f(curlCentered(p + z, 0u) - curlCentered(p - z, 0u),\r\n    curlCentered(p + z, 1u) - curlCentered(p - z, 1u)) * h.z;\r\n  let c = vec3f(dy.y - dz.y, dz.x - dx.y, dx.x - dy.x);\r\n  storeLoaded(cell.id, vec4f(c, length(c)));\r\n}\r\n\r\n// Forces live at cell centers. Transfer to staggered faces by averaging,\r\n// as in Fedkiw/Stam/Jensen 2001 Appendix A; never shift all components alike.\r\nfn centerForce(p: vec3i) -> vec3f {\r\n  let w = center(p);\r\n  if solidAt(w) {\r\n    return vec3f(0);\r\n  }\r\n  let f = velocityCellAverage(fields, p);\r\n  var density = f.x;\r\n  if coarseSmoke() {\r\n    density = smokeVelocityAverage(p);\r\n  }\r\n  var confinement = vec3f(0);\r\n  if u.dynamics.y != 0.0 {\r\n    let c = load(auxiliary, p).xyz;\r\n    let eta = vec3f(curlMagnitude(p + vec3i(1, 0, 0)) - curlMagnitude(p - vec3i(1, 0, 0)),\r\n      curlMagnitude(p + vec3i(0, 1, 0)) - curlMagnitude(p - vec3i(0, 1, 0)),\r\n      curlMagnitude(p + vec3i(0, 0, 1)) - curlMagnitude(p - vec3i(0, 0, 1)));\r\n    let spacing = u.grid.xyz;\r\n    confinement = cross(eta / (length(eta) + .0001),\r\n      c) * u.dynamics.y * min(spacing.x,\r\n      min(spacing.y, spacing.z));\r\n  }\r\n  return confinement + externalForces(p,\r\n    w) + vec3f(0,\r\n    u.forces.x * f.y - u.forces.z * density,\r\n    0);\r\n}\r\n\r\n// Whether the brick of velocity cell `p` computes.\r\nfn computesAt(p: vec3i) -> bool {\r\n  return entryComputes(brickEntry(p >> vec3u(u32(u.velocityGrid.w))));\r\n}\r\n\r\n// The force at cell `p`. Bricks that compute have forces, the rest none; rounded toward\r\n// zero to half precision, as the half-float force pool held them.\r\nfn cellForce(p: vec3i) -> vec3f {\r\n  if !computesAt(p) {\r\n    return vec3f(0);\r\n  }\r\n  return truncateHalf(vec4f(centerForce(p), 0)).xyz;\r\n}\r\n\r\n// The tile's forces and those of the cells after it on each axis, which its faces average.\r\nvar<workgroup> forceTile: array<vec3f, 225>;\r\nfn sourceVelocity(value: f32, face: vec3f, component: u32) -> f32 {\r\n  var result = value;\r\n  let list = tileList(EMITTERS);\r\n  for (var i = 0u; i < list.y; i++) {\r\n    let e = emitters[tileLists[list.x + i]];\r\n    if e.rates.w == 0.0 {\r\n      continue;\r\n    }\r\n    let weight = emitterWeight(e, face);\r\n    if weight == 0.0 {\r\n      continue;\r\n    }\r\n    var radial = vec3f(0);\r\n    if e.velocity.w != 0.0 {\r\n      let d = face - e.position.xyz;\r\n      radial = d / max(length(d), 1e-6) * e.velocity.w;\r\n    }\r\n    result = mix(result,\r\n      e.velocity[component] + radial[component],\r\n      1.0 - exp(-e.rates.w * weight * u.grid.w));\r\n  }\r\n  let mesh = meshSourceAt(face);\r\n  if mesh.motion.w > 0.0 {\r\n    result = mix(result, mesh.motion[component] / mesh.motion.w,\r\n      1.0 - exp(-mesh.motion.w * u.grid.w));\r\n  }\r\n  return result;\r\n}\r\n\r\n@compute @workgroup_size(8, 4, 4)\r\nfn applyForces(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_id) local: vec3u,\r\n  @builtin(local_invocation_index) lane: u32) {\r\n  let cell = listedCell(group, local, vec3u(8, 4, 4));\r\n  if cell.listed {\r\n    let origin = cell.id - vec3i(local);\r\n    for (var i = lane; i < 225u; i += 128u) {\r\n      let q = vec3u(i % 9u, (i / 9u) % 5u, i / 45u);\r\n      // Only cells past the tile on one axis are read.\r\n      if dot(vec3u(q >= vec3u(8u, 4u, 4u)), vec3u(1u)) < 2u {\r\n        forceTile[i] = cellForce(origin + vec3i(q));\r\n      }\r\n    }\r\n  }\r\n  workgroupBarrier();\r\n  if !cell.listed || !cell.interior {\r\n    return;\r\n  }\r\n  let p = cell.id;\r\n  let pos = center(p);\r\n  let halfCell = .5 * u.grid.xyz;\r\n  let t = local.x + 9u * (local.y + 5u * local.z);\r\n  let centered = forceTile[t];\r\n  let force = .5 * (centered + vec3f(forceTile[t + 1u].x,\r\n      forceTile[t + 9u].y,\r\n      forceTile[t + 45u].z));\r\n  let v = cellVelocity(p) * exp(-u.forces.w * u.grid.w) + u.grid.w * force;\r\n  let sourced = vec3f(sourceVelocity(v.x, pos + vec3f(halfCell.x, 0, 0), 0u),\r\n    sourceVelocity(v.y, pos + vec3f(0, halfCell.y, 0), 1u),\r\n    sourceVelocity(v.z, pos + vec3f(0, 0, halfCell.z), 2u));\r\n  storeLoaded(p, vec4f(enforceFaces(sourced, pos), 0));\r\n}\r\n\r\n@compute @workgroup_size(8, 4, 4)\r\nfn computeDivergence(@builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_id) local: vec3u) {\r\n  let cell = listedCell(group, local, vec3u(8, 4, 4));\r\n  if !cell.listed || !cell.interior {\r\n    return;\r\n  }\r\n  let p = cell.id;\r\n  let h = u.grid.xyz;\r\n  let reference = min(h.x, min(h.y, h.z));\r\n  let centered = cellVelocity(p);\r\n  let divergence = (centered.x - cellVelocity(p - vec3i(1,\r\n        0,\r\n        0)).x) / h.x + (centered.y - cellVelocity(p - vec3i(0,\r\n        1,\r\n        0)).y) / h.y + (centered.z - cellVelocity(p - vec3i(0,\r\n        0,\r\n        1)).z) / h.z;\r\n  writeScalar(p, reference * reference * (divergence - velocityCellAverage(expansionRate, p).x));\r\n}\r\n\r\n// Pressure unknowns, as the pressure solver's finest level defines them: cells whose\r\n// own brick and the bricks of their negative neighbors compute. Around them lies a\r\n// one-cell ring of still, ambient air at zero pressure. Below the ground is solid, so no\r\n// brick there needs to compute.\r\n@group(0) @binding(39) var<storage, read_write> brickState: array<u32>;\r\nfn pressureUnknown(p: vec3i) -> bool {\r\n  var lo = (p - 1) >> vec3u(u32(u.velocityGrid.w));\r\n  if u.counts.w > .5 {\r\n    lo.y = max(lo.y, 0);\r\n  }\r\n  let hi = p >> vec3u(u32(u.velocityGrid.w));\r\n  for (var z = lo.z; z <= hi.z; z++) {\r\n    for (var y = lo.y; y <= hi.y; y++) {\r\n      for (var x = lo.x; x <= hi.x; x++) {\r\n        if !entryComputes(brickEntry(vec3i(x, y, z))) {\r\n          return false;\r\n        }\r\n      }\r\n    }\r\n  }\r\n  return true;\r\n}\r\n\r\nfn projectComponent(p: vec3i,\r\n  offset: vec3i,\r\n  axis: u32,\r\n  centerPressure: f32,\r\n  value: f32) -> f32 {\r\n  let neighbor = p + offset;\r\n  if solidAt(center(neighbor)) {\r\n    return 0;\r\n  }\r\n  // Faces with no pressure unknown on either side belong to the ambient ring.\r\n  if !pressureUnknown(p) && !pressureUnknown(neighbor) {\r\n    return 0;\r\n  }\r\n  return value - (cellPressure(neighbor) - centerPressure) / u.grid[axis];\r\n}\r\n\r\n@compute @workgroup_size(8, 4, 4)\r\nfn project(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_id) local: vec3u) {\r\n  let cell = listedCell(group, local, vec3u(8, 4, 4));\r\n  if !cell.listed || !cell.interior {\r\n    return;\r\n  }\r\n  let p = cell.id;\r\n  if solidAt(center(p)) {\r\n    storeVector(p, vec4f(0));\r\n    return;\r\n  }\r\n  let centerPressure = cellPressure(p);\r\n  let v = cellVelocity(p);\r\n  // Each face's solid test also enforces zero flux: no second geometry traversal.\r\n  let projected = vec3f(projectComponent(p, vec3i(1, 0, 0), 0u, centerPressure, v.x),\r\n    projectComponent(p, vec3i(0, 1, 0), 1u, centerPressure, v.y),\r\n    projectComponent(p, vec3i(0, 0, 1), 2u, centerPressure, v.z));\r\n  storeVector(p, vec4f(projected, 0));\r\n}\r\n", Ae = "// Pool growth.\r\n// Assembled with the other fluid modules by ShaderSources.ts.\r\n// The slots a grown pool added: the first new slot and the new slot count.\r\nstruct PoolGrowth {\r\n  slots: vec4u,\r\n};\r\n\r\n@group(0) @binding(51) var<uniform> growth: PoolGrowth;\r\n// The pool grew: its new slots go under the free stack, which the host moved up to make\r\n// room, so the stack's top, and the slots the next steps take, do not depend on when the\r\n// pool grew.\r\n@compute @workgroup_size(64)\r\nfn growFreeList(@builtin(global_invocation_id) id: vec3u) {\r\n  let added = growth.slots.y;\r\n  if id.x < added {\r\n    freeSlots[id.x] = growth.slots.x + added - 1u - id.x;\r\n  }\r\n  if id.x == 0u {\r\n    atomicAdd(&poolState.free, i32(added));\r\n  }\r\n}\r\n", je = "enable f16;\r\n// Pressure and the Poisson RHS live in the independently sized velocity brick slots, in\r\n// half precision (pressure.wgsl). Loads promote to f32 for divergence and projection;\r\n// only stores round to half precision.\r\n@group(0) @binding(4) var<storage, read> pressure: array<f16>;\r\n@group(0) @binding(7) var<storage, read_write> outputScalar: array<f16>;\r\n// The velocity cell `p`'s place in the slot at `page`.\r\nfn scalarIndex(p: vec3i, page: i32) -> u32 {\r\n  let side = 1u << u32(u.velocityGrid.w);\r\n  let local = vec3u(p & vec3i(i32(side) - 1));\r\n  return pageSlot(page) * side * side * side + (local.z * side + local.y) * side + local.x;\r\n}\r\n\r\n// Cells of bricks without a slot hold zero pressure.\r\nfn cellPressure(p: vec3i) -> f32 {\r\n  let page = brickPage(p >> vec3u(u32(u.velocityGrid.w)));\r\n  if page < 0 {\r\n    return 0.0;\r\n  }\r\n  return f32(pressure[scalarIndex(p, page)]);\r\n}\r\n\r\nfn writeScalar(p: vec3i, value: f32) {\r\n  let page = brickPage(p >> vec3u(u32(u.velocityGrid.w)));\r\n  if page >= 0 {\r\n    outputScalar[scalarIndex(p, page)] = f16(value);\r\n  }\r\n}\r\n\r\n// Zero both pressures and the divergence in the cells of bricks that stopped computing\r\n// or got a fresh slot.\r\n@group(0) @binding(60) var<storage, read_write> secondScalar: array<f16>;\r\n@group(0) @binding(61) var<storage, read_write> thirdScalar: array<f16>;\r\nfn zeroScalars(p: vec3i, page: i32) {\r\n  let index = scalarIndex(p, page);\r\n  outputScalar[index] = 0h;\r\n  secondScalar[index] = 0h;\r\n  thirdScalar[index] = 0h;\r\n}\r\n\r\n// Debug views: a listed brick's pressure or divergence, whichever binding 4 holds, into its\r\n// fine correction-scratch slot, using the velocity cells plus their one-cell apron.\r\n// At coarse velocity resolutions this fits entirely inside the fine slot interior,\r\n// preserving fine-grid aprons for later scalar transport. Each brick writes its own\r\n// apron from its positive neighbors, or zero where they have no slot.\r\n@compute @workgroup_size(8, 4, 4)\r\nfn exportScalars(@builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_id) local: vec3u) {\r\n  let cell = listedCell(group, local, vec3u(8, 4, 4));\r\n  if !cell.listed || !cell.interior {\r\n    return;\r\n  }\r\n  let texel = velocityScratchTexel(cell.id, cellPage(cell.id));\r\n  textureStore(outputVector, texel, vec4f(cellPressure(cell.id), 0, 0, 0));\r\n  let last = (cell.id & cellMask()) == cellMask();\r\n  for (var m = 1u; m < 8u; m++) {\r\n    let axes = (vec3u(m) & vec3u(1u, 2u, 4u)) != vec3u(0);\r\n    if any(axes & !last) {\r\n      continue;\r\n    }\r\n    let step = select(vec3i(0), vec3i(1), axes);\r\n    textureStore(outputVector, texel + step, vec4f(cellPressure(cell.id + step), 0, 0, 0));\r\n  }\r\n}\r\n", Me = "// Sparse grid addressing, interpolation, and interior/apron writes.\r\n// Assembled with the other fluid modules by ShaderSources.ts.\r\n// Sparse pool addressing and interpolation\r\n// Each grid shares the fine brick footprint, with its own cells per side.\r\nfn brickShift(spacing: vec3f) -> u32 {\r\n  if spacing.x == u.velocityGrid.x {\r\n    return u32(u.velocityGrid.w);\r\n  }\r\n  if spacing.x == u.fieldGrid.x {\r\n    return u32(u.pool.w);\r\n  }\r\n  return u32(u.noise.w);\r\n}\r\n\r\nfn coarseSmoke() -> bool {\r\n  return u.noise.z > 1.0;\r\n}\r\n\r\nfn smokeSpacing() -> vec3f {\r\n  return u.fieldGrid.xyz * max(1.0, u.noise.z);\r\n}\r\n\r\n@group(0) @binding(73) var smokeDensity: texture_3d<f32>;\r\nfn gridShift() -> u32 {\r\n  return brickShift(u.grid.xyz);\r\n}\r\n\r\nfn brickSize() -> u32 {\r\n  return 1u << gridShift();\r\n}\r\n\r\nfn cellMask() -> vec3i {\r\n  return vec3i(i32(brickSize()) - 1);\r\n}\r\n\r\n// The slot at `page` (pool.wgsl).\r\nfn pageSlot(page: i32) -> u32 {\r\n  return poolSlot(page, u.pool.xy);\r\n}\r\n\r\n// A listed brick's cell; the brick becomes home (tiles.wgsl), its record shared by the\r\n// workgroup. Every lane must call this, before any return.\r\nstruct ListedCell {\r\n  id: vec3i,\r\n  brick: u32,\r\n  listed: bool,\r\n  interior: bool\r\n};\r\n\r\nfn listedCell(group: vec3u, local: vec3u, workgroup: vec3u) -> ListedCell {\r\n  let index = listedBrick(group);\r\n  let listed = index < brickList[0];\r\n  var id = 0u;\r\n  if listed {\r\n    id = brickList[index + 1u];\r\n  }\r\n  loadHomeRecord(id, (local.z * workgroup.y + local.y) * workgroup.x + local.x, listed);\r\n  if !listed {\r\n    return ListedCell(vec3i(0), 0u, false, false);\r\n  }\r\n  enterBrick(id, true);\r\n  home.inWorkgroup = true;\r\n  return ListedCell(brickTileCell(home.brick, group.x, brickSize(), workgroup, local),\r\n    id, true, all(local < vec3u(brickSize())));\r\n}\r\n\r\n// Cell `p` of a pool on a grid of cells `spacing` meters wide: zero in a brick without a slot.\r\nfn loadCell(t: texture_3d<f32>, p: vec3i, spacing: vec3f) -> vec4f {\r\n  let shift = brickShift(spacing);\r\n  let page = brickPage(p >> vec3u(shift));\r\n  if page < 0 {\r\n    return vec4f(0);\r\n  }\r\n  return textureLoad(t, poolOrigin(page, shift) + (p & vec3i((1 << shift) - 1)), 0);\r\n}\r\n\r\n// Cell `p` of a pool on the grid this kernel writes.\r\nfn load(t: texture_3d<f32>, p: vec3i) -> vec4f {\r\n  return loadCell(t, p, u.grid.xyz);\r\n}\r\n\r\n// A trilinear sample at `position`, in cells of a grid with cell centers at .5. A sample\r\n// based in a brick with a slot is one filtered fetch inside that slot; its apron supplies\r\n// the neighbors past the brick.\r\nfn sampleCells(field: texture_3d<f32>, position: vec3f, spacing: vec3f) -> vec4f {\r\n  let shift = brickShift(spacing);\r\n  let base = vec3i(floor(position - .5));\r\n  let brick = base >> vec3u(shift);\r\n  let entry = brickEntry(brick);\r\n  let page = entryPage(entry);\r\n  let last = (1 << shift) - 1;\r\n  // Whether the sample reaches the cells after the base brick, which its apron copies.\r\n  let apron = any((base & vec3i(last)) == vec3i(last));\r\n  if page >= 0 && !(apron && entryFresh(entry)) {\r\n    let texel = vec3f(poolOrigin(page, shift)) + position - vec3f(brick << vec3u(shift));\r\n    return textureSampleLevel(field, linearSampler, texel / vec3f(textureDimensions(field)), 0);\r\n  }\r\n  // An empty base brick reads zero unless the sample reaches past it. Past a fresh slot or\r\n  // an empty brick, interpolate cell by cell.\r\n  if page < 0 && !apron {\r\n    return vec4f(0);\r\n  }\r\n  let fraction = position - .5 - vec3f(base);\r\n  var value = vec4f(0);\r\n  for (var z = 0; z < 2; z++) {\r\n    for (var y = 0; y < 2; y++) {\r\n      for (var x = 0; x < 2; x++) {\r\n        let weights = mix(1.0 - fraction, fraction, vec3f(f32(x), f32(y), f32(z)));\r\n        value += loadCell(field, base + vec3i(x, y, z), spacing) * (weights.x * weights.y * weights.z);\r\n      }\r\n    }\r\n  }\r\n  return value;\r\n}\r\n\r\n// A trilinear sample at world position `w`.\r\nfn sampleAt(field: texture_3d<f32>, position: vec3f, spacing: vec3f) -> vec4f {\r\n  return sampleCells(field, position / spacing, spacing);\r\n}\r\n\r\n// The cells from `base` to `base + extent` of a pool on the grid this kernel writes, read\r\n// with one page lookup. Within one brick and its apron, they lie in one slot. Mode 1 reads\r\n// that slot from `texel`, 2 reads zero (an empty brick the block stays inside), and 0\r\n// reads cell by cell.\r\nconst BLOCK_CELL_LOOKUPS: u32 = 0u;\r\nconst BLOCK_SLOT_LOOKUP: u32 = 1u;\r\nconst BLOCK_EMPTY: u32 = 2u;\r\nstruct SampleBlock {\r\n  texel: vec3i,\r\n  mode: u32\r\n};\r\n\r\nfn blockAt(base: vec3i, extent: vec3i) -> SampleBlock {\r\n  let size = i32(brickSize());\r\n  let local = base & vec3i(size - 1);\r\n  if any(local + extent > vec3i(size)) {\r\n    return SampleBlock(vec3i(0), BLOCK_CELL_LOOKUPS);\r\n  }\r\n  let entry = brickEntry(base >> vec3u(gridShift()));\r\n  let page = entryPage(entry);\r\n  // Whether the block reaches the brick's apron, which a fresh slot does not copy yet.\r\n  let apron = any(local + extent == vec3i(size));\r\n  if page >= 0 && !(apron && entryFresh(entry)) {\r\n    return SampleBlock(poolOrigin(page, gridShift()) + local, BLOCK_SLOT_LOOKUP);\r\n  }\r\n  if page < 0 && !apron {\r\n    return SampleBlock(vec3i(0), BLOCK_EMPTY);\r\n  }\r\n  return SampleBlock(vec3i(0), BLOCK_CELL_LOOKUPS);\r\n}\r\n\r\nfn blockLoad(t: texture_3d<f32>, block: SampleBlock, base: vec3i, offset: vec3i) -> vec4f {\r\n  if block.mode == BLOCK_SLOT_LOOKUP {\r\n    return textureLoad(t, block.texel + offset, 0);\r\n  }\r\n  if block.mode == BLOCK_EMPTY {\r\n    return vec4f(0);\r\n  }\r\n  return load(t, base + offset);\r\n}\r\n\r\n// Stores of the grid this kernel writes. A cell goes to its brick's slot, and to the\r\n// apron of every brick before it whose apron copies the cell: cells on a brick's first\r\n// layer on any axis. `page` is the cell's brick's page.\r\nfn apronCopies(cell: vec3i) -> bool {\r\n  return any((cell & cellMask()) == vec3i(0));\r\n}\r\n\r\nfn apronStep(cell: vec3i, m: u32) -> vec3i {\r\n  let axes = (vec3u(m) & vec3u(1u, 2u, 4u)) != vec3u(0);\r\n  if any(axes & ((cell & cellMask()) != vec3i(0))) {\r\n    return vec3i(0);\r\n  }\r\n  return select(vec3i(0), vec3i(1), axes);\r\n}\r\n\r\nfn slotTexel(cell: vec3i, page: i32) -> vec3i {\r\n  return poolOrigin(page, gridShift()) + (cell & cellMask());\r\n}\r\n\r\nfn cellPage(cell: vec3i) -> i32 {\r\n  return brickPage(cell >> vec3u(gridShift()));\r\n}\r\n\r\n// A donor slot has fineBrickCells^3 words, doubled when velocity uses the fine grid.\r\n// Flatten the current grid's cells into it;\r\n// velocity uses two adjacent words, with the first always aligned to an even X.\r\nfn donorTexel(cell: vec3i, wordsShift: u32) -> vec3i {\r\n  let shift = u32(u.pool.w);\r\n  let widthShift = shift + select(0u, 1u, u.velocityGrid.x == u.fieldGrid.x);\r\n  let dimensions = vec3u(1u << widthShift, 1u << shift, 1u << shift);\r\n  let local = vec3u(cell & cellMask());\r\n  let size = brickSize();\r\n  let index = ((local.z * size + local.y) * size + local.x) << wordsShift;\r\n  let page = u32(cellPage(cell));\r\n  let origin = vec3u(page & 255u, (page >> 8u) & 255u, page >> 16u) * dimensions;\r\n  let offset = vec3u(index & (dimensions.x - 1u),\r\n    (index >> widthShift) & (dimensions.y - 1u),\r\n    index >> (widthShift + shift));\r\n  return vec3i(origin + offset);\r\n}\r\n\r\nfn writeVector(cell: vec3i, page: i32, value: vec4f) {\r\n  textureStore(outputVector, slotTexel(cell, page), value);\r\n  if !apronCopies(cell) {\r\n    return;\r\n  }\r\n  let brick = cell >> vec3u(gridShift());\r\n  for (var m = 1u; m < 8u; m++) {\r\n    let step = apronStep(cell, m);\r\n    if all(step == vec3i(0)) {\r\n      continue;\r\n    }\r\n    let neighbor = brickPage(brick - step);\r\n    if neighbor >= 0 {\r\n      textureStore(outputVector, slotTexel(cell, neighbor) + step * i32(brickSize()), value);\r\n    }\r\n  }\r\n}\r\n\r\nfn storeVector(cell: vec3i, value: vec4f) {\r\n  let page = cellPage(cell);\r\n  if page >= 0 {\r\n    writeVector(cell, page, value);\r\n  }\r\n}\r\n\r\n// Stores of a pool that is only loaded cell by cell, never filtered, which needs no apron.\r\nfn storeLoaded(cell: vec3i, value: vec4f) {\r\n  let page = cellPage(cell);\r\n  if page >= 0 {\r\n    textureStore(outputVector, slotTexel(cell, page), value);\r\n  }\r\n}\r\n\r\nfn writeExpansion(cell: vec3i, page: i32, value: f32) {\r\n  textureStore(outputExpansion, slotTexel(cell, page), vec4f(value, 0, 0, 0));\r\n  if !apronCopies(cell) {\r\n    return;\r\n  }\r\n  let brick = cell >> vec3u(gridShift());\r\n  for (var m = 1u; m < 8u; m++) {\r\n    let step = apronStep(cell, m);\r\n    if all(step == vec3i(0)) {\r\n      continue;\r\n    }\r\n    let neighbor = brickPage(brick - step);\r\n    if neighbor >= 0 {\r\n      textureStore(outputExpansion,\r\n        slotTexel(cell, neighbor) + step * i32(brickSize()),\r\n        vec4f(value, 0, 0, 0));\r\n    }\r\n  }\r\n}\r\n\r\nfn storeExpansion(cell: vec3i, value: f32) {\r\n  let page = cellPage(cell);\r\n  if page >= 0 {\r\n    writeExpansion(cell, page, value);\r\n  }\r\n}\r\n\r\n// The world position of the center of cell `id` of the grid this kernel writes.\r\nfn center(id: vec3i) -> vec3f {\r\n  return (vec3f(id) + .5) * u.grid.xyz;\r\n}\r\n\r\n// Box average of the field cells under one velocity cell. Each linear sample sits\r\n// on the shared corner of a 2x2x2 block of field cells and returns its exact mean.\r\nfn velocityCellAverage(t: texture_3d<f32>, id: vec3i) -> vec4f {\r\n  // round: .12 / .06 is 1.9999999 on some GPUs, which would leave no blocks and a 0 / 0.\n  let ratio = round(u.velocityGrid.x / u.fieldGrid.x);\r\n  if ratio < 1.5 {\r\n    return loadCell(t, id, u.fieldGrid.xyz);\r\n  }\r\n  let blocks = u32(ratio) / 2u;\r\n  var sum = vec4f(0);\r\n  for (var z = 0u; z < blocks; z++) {\r\n    for (var y = 0u; y < blocks; y++) {\r\n      for (var x = 0u; x < blocks; x++) {\r\n        let corner = vec3f(id) * ratio + 1.0 + 2.0 * vec3f(f32(x), f32(y), f32(z));\r\n        sum += sampleCells(t, corner, u.fieldGrid.xyz);\r\n      }\r\n    }\r\n  }\r\n  return sum / f32(blocks * blocks * blocks);\r\n}\r\n", Ne = "// Scalar predictor and bounded transport correction for heat, smoke, lifetime, and fuel.\r\n// Assembled with the other fluid modules by ShaderSources.ts.\r\n// Scalar predictor, bounded correction, and combustion\r\n// Scalars flow in as zero from bricks without a slot. The closed floor and collider cells\r\n// are cleared by scalar evolution. No per-frame boundary fade changes lifetime.\r\nfn sampleScalarsExplicit(t: texture_3d<f32>, grid: vec3f) -> vec4f {\r\n  // Lifetime needs f32 interpolation. Reuse its eight RGBA reads for every channel.\r\n  let base = vec3i(floor(grid));\r\n  let fraction = fract(grid);\r\n  let block = blockAt(base, vec3i(1));\r\n  var value = vec4f(0);\r\n  for (var z = 0; z < 2; z++) {\r\n    for (var y = 0; y < 2; y++) {\r\n      for (var x = 0; x < 2; x++) {\r\n        let weights = mix(1.0 - fraction, fraction, vec3f(f32(x), f32(y), f32(z)));\r\n        value += blockLoad(t, block, base, vec3i(x, y, z)) * weights.x * weights.y * weights.z;\r\n      }\r\n    }\r\n  }\r\n  return value;\r\n}\r\n\r\n// The eight donors of a trilinear sample from `base`: the range of their smoke, heat and\r\n// fuel (x, y, w), which share the bounds test, and of their lifetime, which starts as the\r\n// empty [1, 0].\r\nstruct ScalarDonorRange {\r\n  minimum: vec3h,\r\n  maximum: vec3h,\r\n  lifetimeMinimum: f16,\r\n  lifetimeMaximum: f16\r\n};\r\n\r\nstruct ScalarPrediction {\r\n  value: vec4f,\r\n  donors: ScalarDonorRange\r\n};\r\n\r\nfn predictScalarsWithBounds(base: vec3i, fraction: vec3f) -> ScalarPrediction {\r\n  let block = blockAt(base, vec3i(1));\r\n  if block.mode == BLOCK_EMPTY {\r\n    return ScalarPrediction(vec4f(0), ScalarDonorRange(vec3h(0), vec3h(0), 0.0h, 0.0h));\r\n  }\r\n  // Donors come from rgba16float: half bounds retain their exact stored values.\r\n  // Interpolate all channels from the same reads; only the extrema use half precision.\r\n  var donors = ScalarDonorRange(vec3h(65504.0), vec3h(-65504.0), 1.0h, 0.0h);\r\n  var value = vec4f(0);\r\n  for (var z = 0; z < 2; z++) {\r\n    for (var y = 0; y < 2; y++) {\r\n      for (var x = 0; x < 2; x++) {\r\n        let sample = blockLoad(fields, block, base, vec3i(x, y, z));\r\n        let boundsSample = vec4h(sample);\r\n        donors.minimum = min(donors.minimum, boundsSample.xyw);\r\n        donors.maximum = max(donors.maximum, boundsSample.xyw);\r\n        donors.lifetimeMinimum = min(donors.lifetimeMinimum, boundsSample.z);\r\n        donors.lifetimeMaximum = max(donors.lifetimeMaximum, boundsSample.z);\r\n        let interpolationWeights = mix(1.0 - fraction, fraction, vec3f(f32(x), f32(y), f32(z)));\r\n        value += sample * interpolationWeights.x * interpolationWeights.y * interpolationWeights.z;\r\n      }\r\n    }\r\n  }\r\n  return ScalarPrediction(value, donors);\r\n}\r\n\r\n// A constant donor stencil leaves only its own value.\r\nfn sameDonors(donors: ScalarDonorRange) -> bool {\r\n  return all(donors.minimum == donors.maximum) && donors.lifetimeMinimum == donors.lifetimeMaximum;\r\n}\r\n\r\n// Eight exact half bounds in four words: min smoke/heat, min fuel/lifetime,\r\n// max smoke/heat, max fuel/lifetime. No donor address or trace flags are needed.\r\nfn packScalarBounds(donors: ScalarDonorRange) -> vec4u {\r\n  return vec4u(pack2x16float(vec2f(donors.minimum.xy)),\r\n    pack2x16float(vec2f(vec2h(donors.minimum.z, donors.lifetimeMinimum))),\r\n    pack2x16float(vec2f(donors.maximum.xy)),\r\n    pack2x16float(vec2f(vec2h(donors.maximum.z, donors.lifetimeMaximum))));\r\n}\r\n\r\nfn unpackScalarBounds(words: vec4u) -> ScalarDonorRange {\r\n  let minimum = vec2h(unpack2x16float(words.x));\r\n  let minimumFuelLifetime = vec2h(unpack2x16float(words.y));\r\n  let maximum = vec2h(unpack2x16float(words.z));\r\n  let maximumFuelLifetime = vec2h(unpack2x16float(words.w));\r\n  return ScalarDonorRange(vec3h(minimum, minimumFuelLifetime.x),\r\n    vec3h(maximum, maximumFuelLifetime.x), minimumFuelLifetime.y,\r\n    maximumFuelLifetime.y);\r\n}\r\n\r\n// Rendering borrows the scalar predictor between steps and smooths density into\r\n// its apron, including past the sparse domain. Existing neighbor cells replace\r\n// their apron copies during advection; absent neighbors have no invocation, so\r\n// the last interior cell explicitly restores those apron texels to empty air.\r\nfn clearMissingPredictorApron(cell: vec3i) {\r\n  if u.fuel.w < .5 {\r\n    return;\r\n  }\r\n  let last = (cell & cellMask()) == cellMask();\r\n  if !any(last) {\r\n    return;\r\n  }\r\n  let brick = cell >> vec3u(gridShift());\r\n  let texel = slotTexel(cell, cellPage(cell));\r\n  for (var m = 1u; m < 8u; m++) {\r\n    let axes = (vec3u(m) & vec3u(1u, 2u, 4u)) != vec3u(0);\r\n    if any(axes & !last) {\r\n      continue;\r\n    }\r\n    let step = select(vec3i(0), vec3i(1), axes);\r\n    if brickPage(brick + step) < 0 {\r\n      textureStore(outputVector, texel + step, vec4f(0));\r\n    }\r\n  }\r\n}\r\n\r\n// Corrected transport computes its predictor and cached bounds from one donor scan.\r\n// First-order transport uses hardware interpolation and writes no correction metadata.\r\n@compute @workgroup_size(8, 4, 4)\r\nfn advectScalars(@builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_id) local: vec3u) {\r\n  let cell = listedCell(group, local, vec3u(8, 4, 4));\r\n  if !cell.listed {\r\n    return;\r\n  }\r\n  var trace = cellTrace(cell.id);\r\n  let departure = traceBack(&trace);\r\n  if !SCALAR_MACCORMACK {\r\n    let sampled = sampleAt(fields, departure, u.grid.xyz);\r\n    let predicted = vec4f(select(sampled.x, 0.0, coarseSmoke()), sampled.yzw);\r\n    storeVector(cell.id, vec4f(predicted.xy, clamp(predicted.z, 0.0, 1.0), predicted.w));\r\n    clearMissingPredictorApron(cell.id);\r\n    return;\r\n  }\r\n  // A still trace must stay exactly at its voxel center. Dividing its world position\r\n  // back into grid coordinates can round an edge sample into the empty neighbor.\r\n  let departureCell = vec3f(cell.id) + (departure - trace.position) / u.grid.xyz;\r\n  let donorBase = vec3i(floor(departureCell));\r\n  let prediction = predictScalarsWithBounds(donorBase, fract(departureCell));\r\n  let predicted = vec4f(select(prediction.value.x, 0.0, coarseSmoke()), prediction.value.yzw);\r\n  let lifetime = select(predicted.z, 0.0, u.dynamics.w > .5);\r\n  storeVector(cell.id, vec4f(predicted.xy, lifetime, predicted.w));\r\n  textureStore(outputScalarDonors, donorTexel(cell.id, 0u), packScalarBounds(prediction.donors));\r\n  clearMissingPredictorApron(cell.id);\r\n}\r\n\r\nfn correctedFineScalars(id: vec3i, trace: ptr<function, CellTrace>) -> vec4f {\r\n  // Advection stored the exact half bounds; no source donor addressing or scan remains.\r\n  let texel = slotTexel(id, cellPage(id));\r\n  let donors = unpackScalarBounds(textureLoad(donorCells, donorTexel(id, 0u), 0));\r\n  if sameDonors(donors) {\r\n    return vec4f(vec2f(donors.minimum.xy),\r\n      clamp(f32(donors.lifetimeMinimum), 0.0, 1.0),\r\n      f32(donors.minimum.z));\r\n  }\r\n  let advected = textureLoad(auxiliary, texel, 0);\r\n  // Coarse smoke discards the fine X channel after this function. Variation in\r\n  // that temporary source channel must not force reverse traces when the retained\r\n  // heat/lifetime/fuel are constant. Require the stored predictor to match too:\r\n  // f32 lifetime interpolation followed by a half store can round below the donors.\r\n  let retainedDonors = vec3f(vec3h(donors.minimum.y, donors.lifetimeMinimum, donors.minimum.z));\r\n  if coarseSmoke() && all(donors.minimum.yz == donors.maximum.yz) && donors.lifetimeMinimum == donors.lifetimeMaximum && all(advected.yzw == retainedDonors) {\r\n    return vec4f(advected.xy, clamp(advected.z, 0.0, 1.0), advected.w);\r\n  }\r\n  let forward = traceForward(trace);\r\n  let original = textureLoad(fields, texel, 0);\r\n  // Where the donors' lifetime is constant and the advected lifetime matches it, that is\r\n  // the result: a correction either equals it or reverts to it. Smoke without flame\r\n  // skips the reverse lifetime trace.\r\n  var lifetime = advected.z;\r\n  var reversed: vec3f;\r\n  if donors.lifetimeMinimum != donors.lifetimeMaximum || advected.z != f32(donors.lifetimeMinimum) {\r\n    let forwardCell = vec3f(id) + (forward - (*trace).position) / u.grid.xyz;\r\n    let reversedScalars = sampleScalarsExplicit(auxiliary, forwardCell);\r\n    reversed = reversedScalars.xyw;\r\n    let correctedLifetime = advected.z + .5 * (original.z - reversedScalars.z);\r\n    lifetime = select(correctedLifetime,\r\n      advected.z,\r\n      correctedLifetime < f32(donors.lifetimeMinimum) || correctedLifetime > f32(donors.lifetimeMaximum));\r\n  } else {\r\n    // Without a lifetime correction, hardware filtering remains the cheaper sample.\r\n    reversed = sampleAt(auxiliary, forward, u.grid.xyz).xyw;\r\n  }\r\n  // Use first-order transport where the correction leaves the donor range, like\r\n  // velocity. Clamping there left one-voxel ridges and hard zero edges in smoke.\r\n  let corrected = advected.xyw + .5 * (original.xyw - reversed);\r\n  let bounded = select(corrected,\r\n    advected.xyw,\r\n    (corrected < vec3f(donors.minimum)) | (corrected > vec3f(donors.maximum)));\r\n  return vec4f(bounded.xy, clamp(lifetime, 0.0, 1.0), bounded.z);\r\n}\r\n\r\n// Smoke transport uses its own coarse grid; the fine X channel only stages this\r\n// step's integrated source output for volume averaging, never persistent density.\r\nfn correctedScalars(id: vec3i, trace: ptr<function, CellTrace>) -> vec4f {\r\n  if !SCALAR_MACCORMACK {\r\n    let transported = load(auxiliary, id);\r\n    return vec4f(select(transported.x, 0.0, coarseSmoke()), transported.yzw);\r\n  }\r\n  let corrected = correctedFineScalars(id, trace);\r\n  return vec4f(select(corrected.x, 0.0, coarseSmoke()), corrected.yzw);\r\n}\r\n", Pe = "// Emitter masks, mesh emission lookup, and seeded burst variation.\r\n// Assembled with the other fluid modules by ShaderSources.ts.\r\n// The table of mesh emission of brick id `id`, or -1.\r\nfn meshTable(id: i32) -> i32 {\r\n  return select(-1, meshTables[max(id, 0)], id >= 0);\r\n}\r\n\r\n// Mesh emission is indexed on the field grid, like the solids (solids.wgsl).\r\nfn meshSourceAt(w: vec3f) -> MeshSource {\r\n  if u.counts.z == 0.0 {\r\n    return MeshSource(vec4i(0), vec4f(0), vec4f(0));\r\n  }\r\n  let cell = fieldCell(w);\r\n  let shift = u32(u.pool.w);\r\n  let table = meshTable(brickId(cell >> vec3u(shift)));\r\n  if table < 0 {\r\n    return MeshSource(vec4i(0), vec4f(0), vec4f(0));\r\n  }\r\n  let local = vec3u(cell & vec3i((1 << shift) - 1));\r\n  let index = (((((u32(table) << shift) | local.z) << shift) | local.y) << shift) | local.x;\r\n  return meshSources[meshTables[brickCount() + index]];\r\n}\r\n\r\nfn emitterWeight(e: Emitter, p: vec3f) -> f32 {\r\n  let d = (p - e.position.xyz) / max(e.size.xyz, vec3f(.03));\r\n  var r: f32;\r\n  if e.size.w > .5 {\r\n    r = max(abs(d.x), max(abs(d.y), abs(d.z)));\r\n  } else {\r\n    r = length(d);\r\n  }\r\n  if r >= 1.0 || e.position.w < .5 {\r\n    return 0;\r\n  }\r\n  // Authored compact source mask. Active intervals are resolved by the host.\r\n  return 1.0 - smoothstep(.5, 1.0, r);\r\n}\r\n\r\n// Seeded 3D gradient Perlin noise: corner dot products with quintic interpolation.\r\n// Unlike the velocity curl texture, this is sampled only during burst injection.\r\nfn burstGradient(cell: vec3i, offset: vec3f) -> f32 {\r\n  let c = bitcast<vec3u>(cell);\r\n  var h = c.x * 374761393u + c.y * 668265263u + c.z * 2246822519u + bitcast<u32>(u.noise.y) * 3266489917u;\r\n  h = (h ^ (h >> 13u)) * 1274126177u;\r\n  h = (h ^ (h >> 16u)) & 15u;\r\n  let a = select(offset.y, offset.x, h < 8u);\r\n  let b = select(select(offset.z, offset.x, h == 12u || h == 14u), offset.y, h < 4u);\r\n  return select(-a, a, (h & 1u) == 0u) + select(-b, b, (h & 2u) == 0u);\r\n}\r\n\r\nfn burstPerlin(p: vec3f) -> f32 {\r\n  let cell = vec3i(floor(p));\r\n  let f = fract(p);\r\n  let s = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);\r\n  let a = burstGradient(cell, f);\r\n  let b = burstGradient(cell + vec3i(1, 0, 0), f - vec3f(1, 0, 0));\r\n  let c = burstGradient(cell + vec3i(0, 1, 0), f - vec3f(0, 1, 0));\r\n  let d = burstGradient(cell + vec3i(1, 1, 0), f - vec3f(1, 1, 0));\r\n  let e = burstGradient(cell + vec3i(0, 0, 1), f - vec3f(0, 0, 1));\r\n  let g = burstGradient(cell + vec3i(1, 0, 1), f - vec3f(1, 0, 1));\r\n  let h = burstGradient(cell + vec3i(0, 1, 1), f - vec3f(0, 1, 1));\r\n  let j = burstGradient(cell + vec3i(1, 1, 1), f - vec3f(1, 1, 1));\r\n  return mix(mix(mix(a, b, s.x), mix(c, d, s.x), s.y),\r\n    mix(mix(e, g, s.x), mix(h, j, s.x), s.y),\r\n    s.z);\r\n}\r\n\r\nfn burstPattern(p: vec3f) -> f32 {\r\n  let n = (burstPerlin(p) + .35 * burstPerlin(p * 2.0 + vec3f(5.2, 9.7, 3.1))) / 1.35;\r\n  return clamp(.5 + .5 * n, 0.0, 1.0);\r\n}\r\n\r\nfn burstVariation(e: Emitter, p: vec3f) -> vec2f {\r\n  if e.variation.y == 0.0 {\r\n    return vec2f(1);\r\n  }\r\n  // Source-relative coordinates make translated bursts share the same material\r\n  // pattern. Fixed offsets decorrelate heat and lifetime; neither animates in time.\r\n  let q = (p - e.position.xyz) / e.variation.x + vec3f(3.17, 7.53, 11.29);\r\n  return vec2f(1) - e.variation.y * vec2f(burstPattern(q),\r\n    burstPattern(q + vec3f(17.3, 2.8, 8.6)));\r\n}\r\n", Fe = "// Velocity predictor, donor bounds, and bounded MacCormack correction.\r\n// Assembled with the other fluid modules by ShaderSources.ts.\r\n// Bounds borrow the fine scalar scratch. Keep the velocity cells inside each\r\n// fine slot, away from its apron and every other slot. They are point-loaded, and\r\n// every active brick rewrites them before correction, so no clearing is needed.\r\nfn velocityScratchTexel(cell: vec3i, page: i32) -> vec3i {\r\n  return poolOrigin(page, u32(u.pool.w)) + (cell & vec3i(i32(1u << u32(u.velocityGrid.w)) - 1));\r\n}\r\n\r\nfn storeVelocityBounds(cell: vec3i, lo: vec3f, hi: vec3f) {\r\n  let page = cellPage(cell);\r\n  if page < 0 {\r\n    return;\r\n  }\r\n  textureStore(outputVelocityMin, velocityScratchTexel(cell, page), vec4f(lo, 0));\r\n  textureStore(outputVelocityMax, velocityScratchTexel(cell, page), vec4f(hi, 0));\r\n}\r\n\r\n// Velocity predictor and bounded MacCormack correction\r\n// Traces into bricks without a slot carry still, empty air: open-air inflow takes the\r\n// ambient momentum, not a copy of the outgoing flow (Bridson 2007 notes, section 3.1).\r\n// The component of cell `id` at `w`, and where its trace landed for correctVelocity.\r\nstruct AdvectedComponent {\r\n  value: f32,\r\n  donor: u32\r\n};\r\n\r\nfn advectVelocityComponent(id: vec3i,\r\n  position: vec3f,\r\n  component: u32,\r\n  original: vec3f) -> AdvectedComponent {\r\n  var faceOffset = vec3f(0);\r\n  faceOffset[component] = .5 * u.grid[component];\r\n  let facePosition = position + faceOffset;\r\n  let faceVelocity = velocityOnFace(id, component, original);\r\n  let midpoint = facePosition - .5 * u.grid.w * faceVelocity;\r\n  let departure = facePosition - u.grid.w * velocityAt(midpoint);\r\n  let donorBase = vec3i(floor((departure - faceOffset) / u.grid.xyz - .5));\r\n  return AdvectedComponent(velocityComponentAt(departure, component),\r\n    packDonor(donorBase - id, VELOCITY_DONOR_BITS));\r\n}\r\n\r\nfn writeAdvectedVelocity(id: vec3i, original: vec3f) {\r\n  let position = center(id);\r\n  if solidAt(position) {\r\n    storeVector(id, vec4f(0));\r\n    return;\r\n  }\r\n  // Constant component arguments let the compiler specialize MAC offsets without\r\n  // dynamic vector indexing in a component loop.\r\n  let x = advectVelocityComponent(id, position, 0u, original);\r\n  let y = advectVelocityComponent(id, position, 1u, original);\r\n  let z = advectVelocityComponent(id, position, 2u, original);\r\n  storeVector(id, vec4f(x.value, y.value, z.value, 0));\r\n  // Solid cells skip correction: they store no donors.\r\n  let donor = donorTexel(id, 1u);\r\n  textureStore(outputScalarDonors, donor, vec4u(x.donor | (y.donor << 16u), 0u, 0u, 0u));\r\n  textureStore(outputScalarDonors, donor + vec3i(1, 0, 0), vec4u(z.donor, 0u, 0u, 0u));\r\n}\r\n\r\n// All three MAC components reuse these donor bounds. Values are selected from\r\n// half-float inputs, so writing the min/max to half-float loses no precision.\r\n// An 8x8x4 group shares its one-cell positive halo: 405 loads for 256 cells,\r\n// instead of eight loads per cell. All invocations must reach the barrier.\r\nvar<workgroup> boundsTile: array<vec4f, 405>;\r\n@compute @workgroup_size(8, 8, 4)\r\nfn advectVelocityWithBounds(@builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_id) local: vec3u,\r\n  @builtin(local_invocation_index) lane: u32) {\r\n  // The list count is not uniform to the compiler: every lane reaches the barrier.\r\n  let cell = listedCell(group, local, vec3u(8, 8, 4));\r\n  let id = cell.id;\r\n  let origin = id - vec3i(local);\r\n  if cell.listed {\r\n    // The tile and its halo lie in one brick and its apron.\r\n    let block = blockAt(origin, vec3i(8, 8, 4));\r\n    for (var i = lane; i < 405u; i += 256u) {\r\n      let p = vec3i(vec3u(i % 9u, (i / 9u) % 9u, i / 81u));\r\n      boundsTile[i] = blockLoad(velocity, block, origin, p);\r\n    }\r\n  }\r\n  workgroupBarrier();\r\n  if !cell.listed || !cell.interior {\r\n    return;\r\n  }\r\n  writeAdvectedVelocity(id, boundsTile[(local.z * 9u + local.y) * 9u + local.x].xyz);\r\n  var lo = vec3f(1e5);\r\n  var hi = vec3f(-1e5);\r\n  for (var z = 0u; z < 2u; z++) {\r\n    for (var y = 0u; y < 2u; y++) {\r\n      for (var x = 0u; x < 2u; x++) {\r\n        let p = local + vec3u(x, y, z);\r\n        let v = boundsTile[(p.z * 9u + p.y) * 9u + p.x].xyz;\r\n        lo = min(lo, v);\r\n        hi = max(hi, v);\r\n      }\r\n    }\r\n  }\r\n  storeVelocityBounds(id, lo, hi);\r\n}\r\n\r\n// Both bounds textures share the same atlas layout: resolve their slot once.\r\n// Bricks without a slot contribute the ambient range [0, 0].\r\nfn velocityBoundsAt(base: vec3i, component: u32) -> vec2f {\r\n  let page = cellPage(base);\r\n  if page < 0 {\r\n    return vec2f(0);\r\n  }\r\n  let texel = velocityScratchTexel(base, page);\r\n  return vec2f(textureLoad(velocityMin, texel, 0)[component],\r\n    textureLoad(velocityMax, texel, 0)[component]);\r\n}\r\n\r\nfn correctVelocityComponent(\r\n  id: vec3i,\r\n  position: vec3f,\r\n  component: u32,\r\n  original: vec3f,\r\n  predicted: f32,\r\n  packedDonor: u32\r\n) -> f32 {\r\n  var faceOffset = vec3f(0);\r\n  faceOffset[component] = .5 * u.grid[component];\r\n  let facePosition = position + faceOffset;\r\n  // Use the predictor's cached departure cell. Only traces outside the packed\r\n  // offset range need another backward RK2 trace.\r\n  var donorBase = id + unpackDonor(packedDonor, VELOCITY_DONOR_BITS);\r\n  var faceVelocity = vec3f(0);\r\n  let needsRetrace = packedDonor == noDonor(VELOCITY_DONOR_BITS);\r\n  if needsRetrace {\r\n    faceVelocity = velocityOnFace(id, component, original);\r\n    let backwardMidpoint = facePosition - .5 * u.grid.w * faceVelocity;\r\n    let departure = facePosition - u.grid.w * velocityAt(backwardMidpoint) - faceOffset;\r\n    donorBase = vec3i(floor(departure / u.grid.xyz - .5));\r\n  }\r\n  let bounds = velocityBoundsAt(donorBase, component);\r\n  // A singleton donor range with an identical predictor cannot change: every\r\n  // correction either equals that value or falls back to the predictor. Checking\r\n  // predictor equality preserves half-store rounding and fresh-slot interpolation.\r\n  // Quiet/constant regions skip the face sample, forward RK2 trace and reverse fetch.\r\n  if bounds.x == bounds.y && predicted == bounds.x {\r\n    return predicted;\r\n  }\r\n  // Both RK2 traces start at the same face; share its velocity if we retraced.\r\n  if !needsRetrace {\r\n    faceVelocity = velocityOnFace(id, component, original);\r\n  }\r\n  let reverseDt = -u.grid.w;\r\n  let forwardMidpoint = facePosition - .5 * reverseDt * faceVelocity;\r\n  let forward = facePosition - reverseDt * velocityAt(forwardMidpoint) - faceOffset;\r\n  let reversed = sampleAt(auxiliary, forward, u.grid.xyz)[component];\r\n  let corrected = predicted + .5 * (original[component] - reversed);\r\n  // Revert to first-order transport at extrema instead of introducing new peaks.\r\n  return select(corrected, predicted, corrected < bounds.x || corrected > bounds.y);\r\n}\r\n\r\n@compute @workgroup_size(8, 8, 4)\r\nfn correctVelocity(@builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_id) local: vec3u) {\r\n  let cell = listedCell(group, local, vec3u(8, 8, 4));\r\n  if !cell.listed || !cell.interior {\r\n    return;\r\n  }\r\n  let id = cell.id;\r\n  let w = center(id);\r\n  if solidAt(w) {\r\n    storeLoaded(id, vec4f(0));\r\n    return;\r\n  }\r\n  let advected = load(auxiliary, id).xyz;\r\n  let original = load(velocity, id).xyz;\r\n  let donor = donorTexel(id, 1u);\r\n  let xy = textureLoad(donorCells, donor, 0).x;\r\n  let z = textureLoad(donorCells, donor + vec3i(1, 0, 0), 0).x;\r\n  let result = vec3f(correctVelocityComponent(id, w, 0u, original, advected.x, xy & 65535u),\r\n    correctVelocityComponent(id, w, 1u, original, advected.y, xy >> 16u),\r\n    correctVelocityComponent(id, w, 2u, original, advected.z, z));\r\n  storeLoaded(id, vec4f(result, 0));\r\n}\r\n", Ie = "// Clear new or retired slots and their apron copies before reuse.\r\n// Assembled with the other fluid modules by ShaderSources.ts.\r\n// Zeroing. Every cell of a listed slot, so the slot never holds stale values; a fresh\r\n// slot's apron too. Zeroed cells also reach the aprons that copy them.\r\n@group(0) @binding(49) var<storage, read> zeroList: array<u32>;\r\nstruct ZeroCell {\r\n  id: vec3i,\r\n  page: i32,\r\n  fresh: bool,\r\n  listed: bool\r\n};\r\n\r\nfn zeroCell(group: vec3u, local: vec3u, workgroup: vec3u) -> ZeroCell {\r\n  let index = listedBrick(group);\r\n  if index >= zeroList[0] {\r\n    return ZeroCell(vec3i(0), -1, false, false);\r\n  }\r\n  let brick = zeroList[1u + 2u * index];\r\n  let payload = zeroList[2u + 2u * index];\r\n  let page = i32(payload & 0xffffffu);\r\n  // A brick that gave up its slot zeroes the aprons its last step's neighbors copy it to.\r\n  enterBrick(brick, true);\r\n  let id = brickTileCell(home.brick, group.x, brickSize(), workgroup, local);\r\n  return ZeroCell(id, page, (payload & FRESH_SLOT) != 0u, all(local < vec3u(brickSize())));\r\n}\r\n\r\n// The apron texels a cell on a brick's last layer owns: past it on those axes.\r\nfn apronTexel(cell: ZeroCell, m: u32) -> vec4i {\r\n  let axes = (vec3u(m) & vec3u(1u, 2u, 4u)) != vec3u(0);\r\n  let last = (cell.id & cellMask()) == cellMask();\r\n  if any(axes & !last) {\r\n    return vec4i(0);\r\n  }\r\n  return vec4i(slotTexel(cell.id, cell.page) + select(vec3i(0), vec3i(1), axes), 1);\r\n}\r\n\r\n// The three vector pools of a grid, zeroed together.\r\n@group(0) @binding(58) var secondVector: texture_storage_3d<rgba16float, write>;\r\n@group(0) @binding(59) var thirdVector: texture_storage_3d<rgba16float, write>;\r\nfn zeroVectorTexel(texel: vec3i) {\r\n  textureStore(outputVector, texel, vec4f(0));\r\n  textureStore(secondVector, texel, vec4f(0));\r\n  textureStore(thirdVector, texel, vec4f(0));\r\n}\r\n\r\n// The cell's texels in every pool, as writeVector stores them, and on a fresh slot the\r\n// apron texels it owns.\r\nfn zeroVectors(cell: ZeroCell) {\r\n  zeroVectorTexel(slotTexel(cell.id, cell.page));\r\n  if apronCopies(cell.id) {\r\n    let brick = cell.id >> vec3u(gridShift());\r\n    for (var m = 1u; m < 8u; m++) {\r\n      let step = apronStep(cell.id, m);\r\n      if all(step == vec3i(0)) {\r\n        continue;\r\n      }\r\n      let neighbor = brickPage(brick - step);\r\n      if neighbor >= 0 {\r\n        zeroVectorTexel(slotTexel(cell.id, neighbor) + step * i32(brickSize()));\r\n      }\r\n    }\r\n  }\r\n  if !cell.fresh {\r\n    return;\r\n  }\r\n  for (var m = 1u; m < 8u; m++) {\r\n    let texel = apronTexel(cell, m);\r\n    if texel.w != 0 {\r\n      zeroVectorTexel(texel.xyz);\r\n    }\r\n  }\r\n}\r\n\r\n// The velocity grid's vector pools, and its pressure and divergence.\r\n@compute @workgroup_size(8, 4, 4)\r\nfn zeroVelocityBricks(@builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_id) local: vec3u) {\r\n  let cell = zeroCell(group, local, vec3u(8, 4, 4));\r\n  if !cell.listed {\r\n    return;\r\n  }\r\n  zeroVectors(cell);\r\n  zeroScalars(cell.id, cell.page);\r\n}\r\n\r\n// The field grid's vector pools and its expansion rate.\r\n@compute @workgroup_size(8, 4, 4)\r\nfn zeroFieldBricks(@builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_id) local: vec3u) {\r\n  let cell = zeroCell(group, local, vec3u(8, 4, 4));\r\n  if !cell.listed {\r\n    return;\r\n  }\r\n  zeroVectors(cell);\r\n  writeExpansion(cell.id, cell.page, 0.0);\r\n  if !cell.fresh {\r\n    return;\r\n  }\r\n  for (var m = 1u; m < 8u; m++) {\r\n    let texel = apronTexel(cell, m);\r\n    if texel.w != 0 {\r\n      textureStore(outputExpansion, texel.xyz, vec4f(0));\r\n    }\r\n  }\r\n}\r\n", Le = "// Forces as rows of vec4s (ForceFields.ts): five per force, then the regions of the\r\n// emitters that targeted forces follow, two each. Directions and centers are in world\r\n// space. A tile lists the forces that reach it (fluid-common.wgsl tileList).\r\nstruct ForceField {\r\n  axis: vec4f, // direction/axis xyz, acceleration strength\r\n  center: vec4f, // center xyz, kind: wind=0, turbulence=1, vortex=2, radial=3\r\n  settings: vec4f, // scale/radius, lift, inward pull, reserved\r\n  source: vec4f, // first region row, region count, has mesh targets, targeted\r\n  size: vec4f, // reserved\r\n};\r\n\r\n@group(0) @binding(30) var<storage, read> forceData: array<vec4f>;\r\n// Velocity cells that mesh targets cover, by brick: each brick id's first entry, or\r\n// NO_COVERAGE, then for each such brick a count and its entries: a force's index and one\r\n// bit per velocity cell of the brick.\r\n@group(0) @binding(31) var<storage, read> forceCoverage: array<u32>;\r\nconst NO_COVERAGE: u32 = 0xffffffffu;\r\nfn forceRecord(index: u32) -> ForceField {\r\n  let row = index * 5u;\r\n  return ForceField(forceData[row],\r\n    forceData[row + 1u],\r\n    forceData[row + 2u],\r\n    forceData[row + 3u],\r\n    forceData[row + 4u]);\r\n}\r\n\r\n// Whether mesh targets of force `index` cover velocity cell `cell`.\r\nfn meshCovers(index: u32, cell: vec3i) -> bool {\r\n  let shift = u32(u.velocityGrid.w);\r\n  let side = 1u << shift;\r\n  let id = brickId(cell >> vec3u(shift));\r\n  if id < 0 {\r\n    return false;\r\n  }\r\n  let first = forceCoverage[id];\r\n  if first == NO_COVERAGE {\r\n    return false;\r\n  }\r\n  let local = vec3u(cell & vec3i(i32(side) - 1));\r\n  let bit = (local.z * side + local.y) * side + local.x;\r\n  for (var entry = 0u; entry < forceCoverage[first]; entry++) {\r\n    let row = first + 1u + entry * (1u + (side * side * side + 31u) / 32u);\r\n    if forceCoverage[row] == index {\r\n      return ((forceCoverage[row + 1u + (bit >> 5u)] >> (bit & 31u)) & 1u) != 0u;\r\n    }\r\n  }\r\n  return false;\r\n}\r\n\r\nfn coverage(f: ForceField, index: u32, cell: vec3i, p: vec3f) -> f32 {\r\n  if f.source.w == 0.0 {\r\n    return 1.0;\r\n  }\r\n  if f.source.z == 1.0 && meshCovers(index, cell) {\r\n    return 1.0;\r\n  }\r\n  var covered = 0.0;\r\n  for (var i = 0u; i < u32(f.source.y); i++) {\r\n    let row = u32(f.source.x) + 2u * i;\r\n    let center = forceData[row];\r\n    let delta = abs((p - center.xyz) / max(forceData[row + 1u].xyz, vec3f(.03)));\r\n    let distance = select(length(delta), max(delta.x, max(delta.y, delta.z)), center.w == 3.0);\r\n    covered = max(covered, 1.0 - smoothstep(.5, 1.0, distance));\r\n  }\r\n  return covered;\r\n}\r\n\r\nfn externalForces(cell: vec3i, p: vec3f) -> vec3f {\r\n  var result = vec3f(0);\r\n  let list = tileList(FORCES);\r\n  for (var i = 0u; i < list.y; i++) {\r\n    let index = tileLists[list.x + i];\r\n    let f = forceRecord(index);\r\n    let weight = coverage(f, index, cell, p);\r\n    if weight == 0.0 {\r\n      continue;\r\n    }\r\n    var acceleration = f.axis.xyz * f.axis.w;\r\n    if f.center.w == 1.0 {\r\n      let q = p * f.settings.x * .65 + vec3f(u.noise.y, -u.noise.x * .7, u.noise.y * .25);\r\n      acceleration = (curlNoise(q) + .45 * curlNoise(q * 2.03 + vec3f(13.7, 5.3, 19.1))) * f.axis.w;\r\n    } else if f.center.w >= 2.0 {\r\n      let delta = p - f.center.xyz;\r\n      var radial = delta;\r\n      if f.center.w == 2.0 {\r\n        radial -= f.axis.xyz * dot(delta, f.axis.xyz);\r\n      }\r\n      let distance = length(radial);\r\n      let radius = max(f.settings.x, .01);\r\n      // Finite at the axis/center and smoothly localized around the radius.\r\n      let direction = radial / max(distance, radius * .25);\r\n      let falloff = 1.0 / (1.0 + dot(radial, radial) / (radius * radius));\r\n      if f.center.w == 2.0 {\r\n        acceleration = (cross(f.axis.xyz,\r\n            direction) * f.axis.w - direction * f.settings.z + f.axis.xyz * f.settings.y) * falloff;\r\n      } else {\r\n        acceleration = direction * f.axis.w * falloff;\r\n      }\r\n    }\r\n    result += acceleration * weight;\r\n  }\r\n  return result;\r\n}\r\n", Re = "// FLAME-LIFETIME-001 equations used by the fluid solver.\r\nstruct FlameParams {\r\n  rates: vec4f, // dt, lifespan, smoke/sec, heat/sec\r\n  extra: vec4f, // authored target divergence (1/sec), padding\r\n  counts: vec4u, // smoke, heat, expansion knot counts, reserved\r\n};\r\n\r\n// Products: smoke, heat and expansion.\r\nstruct FlameResult {\r\n  lifetime: f32,\r\n  products: vec3f\r\n};\r\n\r\nfn rampIntegral(channel: u32, lo: f32, hi: f32) -> f32 {\r\n  var area = 0.0;\r\n  for (var i = 1u; i < flameParams.counts[channel]; i++) {\r\n    let a = flameKnots[channel * 8u + i - 1u];\r\n    let b = flameKnots[channel * 8u + i];\r\n    let left = max(lo, a.x);\r\n    let right = min(hi, b.x);\r\n    if right > left {\r\n      let y0 = mix(a.y, b.y, (left - a.x) / (b.x - a.x));\r\n      let y1 = mix(a.y, b.y, (right - a.x) / (b.x - a.x));\r\n      area += (right - left) * (y0 + y1) * 0.5;\r\n    }\r\n  }\r\n  return area;\r\n}\r\n\r\nfn evaluateFlame(before: f32) -> FlameResult {\r\n  if before <= 0.0 {\r\n    return FlameResult(0.0, vec3f(0));\r\n  }\r\n  let after = max(0.0, before - flameParams.rates.x / flameParams.rates.y);\r\n  let smoke = flameParams.rates.z * flameParams.rates.y * rampIntegral(0u, after, before);\r\n  let heat = flameParams.rates.w * flameParams.rates.y * rampIntegral(1u, after, before);\r\n  // Average across the full step, including any inactive time after expiry.\r\n  let expansion = flameParams.extra.x * (flameParams.rates.y * rampIntegral(2u,\r\n      after,\r\n      before) / flameParams.rates.x);\r\n  return FlameResult(after, vec3f(smoke, heat, expansion));\r\n}\r\n", ze = "// Optional coarse smoke transport. Smoke is a cell-centered concentration, not a\r\n// per-cell amount: source restriction averages fine-cell production by volume.\r\n// Full-resolution smoke stays in the shared scalar transport path.\r\nfn smokeVelocityAverage(p: vec3i) -> f32 {\r\n  let ratio = max(1u, u32(round(u.velocityGrid.x / smokeSpacing().x)));\r\n  if ratio == 1u {\r\n    return sampleAt(smokeDensity, center(p), smokeSpacing()).x;\r\n  }\r\n  let first = vec3f(p) * f32(ratio);\r\n  var density = 0.0;\r\n  for (var z = 0u; z < ratio; z += 2u) {\r\n    for (var y = 0u; y < ratio; y += 2u) {\r\n      for (var x = 0u; x < ratio; x += 2u) {\r\n        density += sampleCells(smokeDensity,\r\n          first + vec3f(f32(x + 1u), f32(y + 1u), f32(z + 1u)),\r\n          smokeSpacing()).x;\r\n      }\r\n    }\r\n  }\r\n  return density / f32(ratio * ratio * ratio / 8u);\r\n}\r\n\r\n// Exact box average using the texture unit to average each 2x2x2 fine-cell block.\r\nfn smokeProduction(cell: vec3i) -> vec4f {\r\n  let ratio = u32(u.noise.z);\r\n  let first = vec3f(cell) * f32(ratio);\r\n  var sum = vec4f(0);\r\n  for (var z = 0u; z < ratio; z += 2u) {\r\n    for (var y = 0u; y < ratio; y += 2u) {\r\n      for (var x = 0u; x < ratio; x += 2u) {\r\n        sum += sampleCells(fields,\r\n          first + vec3f(f32(x + 1u), f32(y + 1u), f32(z + 1u)),\r\n          u.fieldGrid.xyz);\r\n      }\r\n    }\r\n  }\r\n  return sum / f32(ratio * ratio * ratio / 8u);\r\n}\r\n\r\nfn smokeWork(group: vec3u, lane: u32) -> ListedCell {\r\n  let index = listedBrick(group);\r\n  let listed = index < brickList[0];\r\n  var id = 0u;\r\n  if listed {\r\n    id = brickList[index + 1u];\r\n  }\r\n  loadHomeRecord(id, lane, listed);\r\n  if !listed {\r\n    return ListedCell(vec3i(0), 0u, false, false);\r\n  }\r\n  enterBrick(id, true);\r\n  home.inWorkgroup = true;\r\n  return ListedCell(home.brick * i32(brickSize()), id, true, true);\r\n}\r\n\r\nfn smokeCell(first: vec3i, index: u32) -> vec3i {\r\n  let side = brickSize();\r\n  return first + vec3i(vec3u(index % side, (index / side) % side, index / (side * side)));\r\n}\r\n\r\nfn smokeDonorBounds(base: vec3i) -> vec2f {\r\n  let donors = blockAt(base, vec3i(1));\r\n  if donors.mode == BLOCK_EMPTY {\r\n    return vec2f(0);\r\n  }\r\n  var minimumDensity = 1e30;\r\n  var maximumDensity = 0.0;\r\n  for (var k = 0u; k < 8u; k++) {\r\n    let offset = vec3i(vec3u(k, k >> 1u, k >> 2u) & vec3u(1u));\r\n    let value = blockLoad(smokeDensity, donors, base, offset).x;\r\n    minimumDensity = min(minimumDensity, value);\r\n    maximumDensity = max(maximumDensity, value);\r\n  }\r\n  return vec2f(minimumDensity, maximumDensity);\r\n}\r\n\r\n// Rendering smooths into the predictor, including its sparse-domain aprons.\r\n// Neighbor invocations restore populated aprons; these cells clear absent ones.\r\nfn clearMissingSmokePredictorApron(cell: vec3i) {\r\n  if u.fuel.w < .5 {\r\n    return;\r\n  }\r\n  let last = (cell & cellMask()) == cellMask();\r\n  if !any(last) {\r\n    return;\r\n  }\r\n  let brick = cell >> vec3u(gridShift());\r\n  let texel = slotTexel(cell, cellPage(cell));\r\n  for (var m = 1u; m < 8u; m++) {\r\n    let axes = (vec3u(m) & vec3u(1u, 2u, 4u)) != vec3u(0);\r\n    if any(axes & !last) {\r\n      continue;\r\n    }\r\n    let step = select(vec3i(0), vec3i(1), axes);\r\n    if brickPage(brick + step) < 0 {\r\n      textureStore(outputExpansion, texel + step, vec4f(0));\r\n    }\r\n  }\r\n}\r\n\r\n@compute @workgroup_size(64)\r\nfn advectSmoke(@builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_index) lane: u32) {\r\n  let work = smokeWork(group, lane);\r\n  if !work.listed {\r\n    return;\r\n  }\r\n  let side = brickSize();\r\n  for (var index = lane; index < side * side * side; index += 64u) {\r\n    let id = smokeCell(work.id, index);\r\n    var trace = cellTrace(id);\r\n    var density = 0.0;\r\n    if !solidAt(center(id)) {\r\n      let departure = traceBack(&trace);\r\n      density = sampleAt(smokeDensity, departure, u.grid.xyz).x;\r\n      if SCALAR_MACCORMACK {\r\n        let base = vec3i(floor(departure / u.grid.xyz - .5));\r\n        let bounds = smokeDonorBounds(base);\r\n        textureStore(outputScalarDonors, donorTexel(id, 0u),\r\n          vec4u(pack2x16float(bounds), 0u, 0u, 0u));\r\n      }\r\n    }\r\n    storeExpansion(id, density);\r\n    clearMissingSmokePredictorApron(id);\r\n  }\r\n}\r\n\r\n@compute @workgroup_size(64)\r\nfn evolveSmoke(@builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_index) lane: u32) {\r\n  let work = smokeWork(group, lane);\r\n  let side = brickSize();\r\n  var support = 0u;\r\n  if work.listed {\r\n    for (var index = lane; index < side * side * side; index += 64u) {\r\n      let id = smokeCell(work.id, index);\r\n      var trace = cellTrace(id);\r\n      var density = 0.0;\r\n      if !solidAt(center(id)) {\r\n        let predictor = load(auxiliary, id).x;\r\n        var bounded = predictor;\r\n        if SCALAR_MACCORMACK {\r\n          let bounds = unpack2x16float(textureLoad(donorCells, donorTexel(id, 0u), 0).x);\r\n          let minimumDensity = bounds.x;\r\n          let maximumDensity = bounds.y;\r\n          // A singleton donor range can only retain that value or fall back to the\r\n          // predictor. When both are equal, reverse tracing cannot change the result.\r\n          // Requiring predictor equality also preserves fresh-apron interpolation and\r\n          // half-store rounding; no density cutoff or approximation is introduced.\r\n          if minimumDensity != maximumDensity || predictor != minimumDensity {\r\n            let original = load(smokeDensity, id).x;\r\n            let reversedDensity = sampleAt(auxiliary, traceForward(&trace), u.grid.xyz).x;\r\n            let corrected = predictor + .5 * (original - reversedDensity);\r\n            bounded = select(corrected,\r\n              predictor,\r\n              corrected < minimumDensity || corrected > maximumDensity);\r\n          }\r\n        }\r\n        let transported = truncateHalf(vec4f(bounded, 0, 0, 0)).x;\r\n        // Fine evolution already applied half-step dissipation to source production.\r\n        let produced = smokeProduction(id);\r\n        density = max(0.0, transported * exp(-u.dynamics.x * u.grid.w) + produced.x);\r\n        if produced.x == 0.0 && produced.z == 0.0 && max(density,\r\n          max(produced.y, produced.w)) < DORMANT_CUTOFF {\r\n          density = 0.0;\r\n        }\r\n        if density > u.dynamics.z {\r\n          support |= contentSupport(id, traceVelocity(&trace));\r\n        }\r\n      }\r\n      storeExpansion(id, density);\r\n    }\r\n  }\r\n  recordContent(work.brick, work.listed, support, lane);\r\n}\r\n\r\n@group(0) @binding(74) var secondSmoke: texture_storage_3d<r16float, write>;\r\n@group(0) @binding(75) var thirdSmoke: texture_storage_3d<r16float, write>;\r\nfn zeroSmokeTexel(texel: vec3i) {\r\n  textureStore(outputExpansion, texel, vec4f(0));\r\n  textureStore(secondSmoke, texel, vec4f(0));\r\n  textureStore(thirdSmoke, texel, vec4f(0));\r\n}\r\n\r\n@compute @workgroup_size(64)\r\nfn zeroSmokeBricks(@builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_index) lane: u32) {\r\n  let index = listedBrick(group);\r\n  if index >= zeroList[0] {\r\n    return;\r\n  }\r\n  let brick = zeroList[1u + 2u * index];\r\n  let payload = zeroList[2u + 2u * index];\r\n  let page = i32(payload & 0xffffffu);\r\n  enterBrick(brick, true);\r\n  let side = brickSize();\r\n  let first = home.brick * i32(side);\r\n  for (var i = lane; i < side * side * side; i += 64u) {\r\n    let id = smokeCell(first, i);\r\n    zeroSmokeTexel(slotTexel(id, page));\r\n    if apronCopies(id) {\r\n      for (var m = 1u; m < 8u; m++) {\r\n        let step = apronStep(id, m);\r\n        if all(step == vec3i(0)) {\r\n          continue;\r\n        }\r\n        let neighbor = brickPage(home.brick - step);\r\n        if neighbor >= 0 {\r\n          zeroSmokeTexel(slotTexel(id, neighbor) + step * i32(side));\r\n        }\r\n      }\r\n    }\r\n    if (payload & FRESH_SLOT) != 0u {\r\n      let cell = ZeroCell(id, page, true, true);\r\n      for (var m = 1u; m < 8u; m++) {\r\n        let texel = apronTexel(cell, m);\r\n        if texel.w != 0 {\r\n          zeroSmokeTexel(texel.xyz);\r\n        }\r\n      }\r\n    }\r\n  }\r\n}\r\n", j = "// Sparse execution runs kernels over a list of bricks of 8x8x8 velocity cells. A list holds\r\n// its count, then the id of each brick (tiles.wgsl), or for the zeroed bricks an id and a\r\n// page. Dispatch X indexes the workgroup tiles of one brick; Y and Z index the listed brick.\r\nconst BRICK_LIST_SPLIT: u32 = 65535u;\r\nfn listedBrick(group: vec3u) -> u32 {\r\n  return group.y + group.z * BRICK_LIST_SPLIT;\r\n}\r\n\r\nfn brickTileCell(brick: vec3i, tile: u32, size: u32, workgroup: vec3u, local: vec3u) -> vec3i {\r\n  let tiles = max(vec3u(1u), vec3u(size) / workgroup);\r\n  let t = vec3u(tile % tiles.x, (tile / tiles.x) % tiles.y, tile / (tiles.x * tiles.y));\r\n  return brick * i32(size) + vec3i(t * workgroup + local);\r\n}\r\n", M = "// Brick pools: sparse storage for grids that hold content in only a few of their bricks.\r\n// Each brick with a slot owns one slot of a pool texture, a brick of `1 << shift` cells per\r\n// side plus one texel per side: the brick's own cells, then one apron layer holding the\r\n// first cells of the bricks after it on each axis, so a filtered sample based in a brick\r\n// never leaves its slot. A brick's page is where its slot sits in the pool, in slots and\r\n// packed eight bits an axis (x | y << 8 | z << 16), or -1 when the brick has no slot. The\r\n// simulation finds pages through its tile directory (tiles.wgsl), the renderer through the\r\n// page tables of its boxes (volume-bricks.wgsl). Pages and power-of-two bricks keep every\r\n// address to shifts and multiplies: integer division is slow on GPUs.\r\n// The slot at `page`, in a pool of `side.x` slots a row and `side.y` rows a layer: the\r\n// slot's index in the free list and in every per-slot buffer.\r\nfn poolSlot(page: i32, side: vec2f) -> u32 {\r\n  let p = u32(page);\r\n  return ((p >> 16u) * u32(side.y) + ((p >> 8u) & 255u)) * u32(side.x) + (p & 255u);\r\n}\r\n\r\n// The first texel of the slot at `page`, in a pool of bricks `1 << shift` cells wide.\r\nfn poolOrigin(page: i32, shift: u32) -> vec3i {\r\n  let p = u32(page);\r\n  return vec3i(vec3u(p & 255u, (p >> 8u) & 255u, p >> 16u) * ((1u << shift) + 1u));\r\n}\r\n", Be = "// Tiles: the sparse grid's directory (TileDirectory.ts). A tile is 4x4x4 bricks at integer\r\n// coordinates of the world lattice: brick `b` lies in tile `b >> 2`. Each tile owns a tile\r\n// slot; a brick's id is its tile slot * 64 plus its place in the tile, and indexes every\r\n// per-brick array. The directory is read through integer textures, which leave a kernel's\r\n// storage buffers to its fields: WebGPU allows only eight per stage by default.\r\n// Every tile slot's record, a row of 8 texels: the tile's coordinates and state (0 free,\r\n// 1 live, 2 closing: its bricks give up their slots this step), then its 27 neighbors'\r\n// slots, -1 where there is no tile.\r\n@group(0) @binding(63) var tileRecords: texture_2d<i32>;\r\n// Tile coordinates hashed with open addressing, 256 entries a row: x, y, z and the tile\r\n// slot, -1 when empty.\r\n@group(0) @binding(64) var tileTable: texture_2d<i32>;\r\n// Each brick id's entry, 64 a row (a tile slot's bricks): its page (pool.wgsl, 24 bits)\r\n// with a flag for a slot given this step, or -1 without a slot. A brick computes exactly\r\n// while it has a slot. Written by every step's allocation.\r\n@group(0) @binding(65) var brickEntries: texture_2d<i32>;\r\n// Each brick id's record, 7 texels per brick and a tile slot's bricks per row: its\r\n// 27 neighbor entries and whether all its velocity cells are pressure unknowns. Built\r\n// after allocation for every slotted brick; a released brick keeps its last record.\r\nconst BRICK_RECORD_TEXELS: u32 = 7u;\r\nconst BRICK_PRESSURE_FLAG: u32 = 27u;\r\n@group(0) @binding(66) var brickRecords: texture_2d<i32>;\r\n// A slot given this step: its apron does not copy its neighbors yet (fluid-zeroing.wgsl).\r\nconst FRESH_ENTRY: i32 = 0x2000000;\r\nfn entryPage(entry: i32) -> i32 {\r\n  return select(entry & 0xffffff, -1, entry < 0);\r\n}\r\n\r\nfn entryComputes(entry: i32) -> bool {\r\n  return entry >= 0;\r\n}\r\n\r\nfn entryFresh(entry: i32) -> bool {\r\n  return entry >= 0 && (entry & FRESH_ENTRY) != 0;\r\n}\r\n\r\n// The place of offset `d`, each axis -1 to 1, in a table of 27 neighbors.\r\nfn neighborIndex(d: vec3i) -> u32 {\r\n  return u32((d.z + 1) * 9 + (d.y + 1) * 3 + d.x + 1);\r\n}\r\n\r\n// Coordinates and state of the tile in slot `tile`.\r\nfn tileRecord(tile: u32) -> vec4i {\r\n  return textureLoad(tileRecords, vec2u(0u, tile), 0);\r\n}\r\n\r\n// The slot of neighbor `n` of the tile in slot `tile`.\r\nfn tileNeighbor(tile: u32, n: u32) -> i32 {\r\n  return textureLoad(tileRecords, vec2u(1u + n / 4u, tile), 0)[n % 4u];\r\n}\r\n\r\nfn tileHash(t: vec3i) -> u32 {\r\n  let c = bitcast<vec3u>(t);\r\n  return (c.x * 73856093u) ^ (c.y * 19349663u) ^ (c.z * 83492791u);\r\n}\r\n\r\n// The slot of the tile at `t`, or -1. The table is at most half full.\r\nfn findTile(t: vec3i) -> i32 {\r\n  let size = textureDimensions(tileTable);\r\n  let mask = size.x * size.y - 1u;\r\n  var h = tileHash(t) & mask;\r\n  for (var probe = 0u; probe <= mask; probe++) {\r\n    let entry = textureLoad(tileTable, vec2u(h & 255u, h >> 8u), 0);\r\n    if entry.w < 0 {\r\n      break;\r\n    }\r\n    if all(entry.xyz == t) {\r\n      return entry.w;\r\n    }\r\n    h = (h + 1u) & mask;\r\n  }\r\n  return -1;\r\n}\r\n\r\nfn brickLocal(b: vec3i) -> u32 {\r\n  let l = vec3u(b & vec3i(3));\r\n  return (l.z * 4u + l.y) * 4u + l.x;\r\n}\r\n\r\n// The world brick of brick id `id`.\r\nfn brickOf(id: u32) -> vec3i {\r\n  let l = id & 63u;\r\n  return tileRecord(id >> 6u).xyz * 4 + vec3i(vec3u(l & 3u, (l >> 2u) & 3u, l >> 4u));\r\n}\r\n\r\nfn entryById(id: u32) -> i32 {\r\n  return textureLoad(brickEntries, vec2u(id & 63u, id >> 6u), 0).x;\r\n}\r\n\r\n// Word `k` of brick id `id`'s record.\r\nfn recordWord(id: u32, k: u32) -> i32 {\r\n  return textureLoad(brickRecords,\r\n    vec2u((id & 63u) * BRICK_RECORD_TEXELS + k / 4u, id >> 6u),\r\n    0)[k % 4u];\r\n}\r\n\r\n// Where an invocation works: a brick and its tile. Lookups within a brick of the home brick\r\n// read its record, and lookups within a tile of the home tile read the tile's neighbors;\r\n// the rest search the directory. `id` is -1 without a home brick, `tile` -1 without a home.\r\n// `inWorkgroup` when the workgroup holds the home brick's record in `homeRecord`.\r\nstruct Home {\r\n  brick: vec3i,\r\n  id: i32,\r\n  tileCoord: vec3i,\r\n  tile: i32,\r\n  inWorkgroup: bool\r\n};\r\n\r\nvar<private> home: Home = Home(vec3i(0), -1, vec3i(0), -1, false);\r\n// The home brick's record, loaded once by a workgroup that lies inside one brick.\r\nvar<workgroup> homeRecord: array<i32, 28>;\r\n// Make brick id `id` home; `recorded` when its record describes its neighbors.\r\nfn enterBrick(id: u32, recorded: bool) {\r\n  let tile = id >> 6u;\r\n  home = Home(brickOf(id), select(-1, i32(id), recorded), tileRecord(tile).xyz, i32(tile), false);\r\n}\r\n\r\n// Make tile slot `tile` home, without a home brick.\r\nfn enterTile(tile: u32) {\r\n  home = Home(vec3i(0), -1, tileRecord(tile).xyz, i32(tile), false);\r\n}\r\n\r\n// Load brick id `id`'s record into `homeRecord`: lane `lane` of the workgroup loads its\r\n// texel, if `load`. Every lane must call this, then may read it.\r\nfn loadHomeRecord(id: u32, lane: u32, load: bool) {\r\n  if load && lane < 7u {\r\n    let words = textureLoad(brickRecords,\r\n      vec2u((id & 63u) * BRICK_RECORD_TEXELS + lane, id >> 6u),\r\n      0);\r\n    for (var k = 0u; k < 4u; k++) {\r\n      homeRecord[lane * 4u + k] = words[k];\r\n    }\r\n  }\r\n  workgroupBarrier();\r\n}\r\n\r\n// The slot of the tile at `t`, or -1.\r\nfn tileAt(t: vec3i) -> i32 {\r\n  if home.tile >= 0 {\r\n    let d = t - home.tileCoord;\r\n    if all(d == vec3i(0)) {\r\n      return home.tile;\r\n    }\r\n    if all(abs(d) <= vec3i(1)) {\r\n      return tileNeighbor(u32(home.tile), neighborIndex(d));\r\n    }\r\n  }\r\n  return findTile(t);\r\n}\r\n\r\n// The id of world brick `b`, or -1 outside every tile.\r\nfn brickId(b: vec3i) -> i32 {\r\n  let tile = tileAt(b >> vec3u(2u));\r\n  if tile < 0 {\r\n    return -1;\r\n  }\r\n  return tile * 64 + i32(brickLocal(b));\r\n}\r\n\r\n// The entry of world brick `b`.\r\nfn brickEntry(b: vec3i) -> i32 {\r\n  if home.id >= 0 {\r\n    let d = b - home.brick;\r\n    if all(abs(d) <= vec3i(1)) {\r\n      if home.inWorkgroup {\r\n        return homeRecord[neighborIndex(d)];\r\n      }\r\n      return recordWord(u32(home.id), neighborIndex(d));\r\n    }\r\n  }\r\n  let id = brickId(b);\r\n  if id < 0 {\r\n    return -1;\r\n  }\r\n  return entryById(u32(id));\r\n}\r\n\r\n// The page of world brick `b`, or -1 without a slot.\r\nfn brickPage(b: vec3i) -> i32 {\r\n  return entryPage(brickEntry(b));\r\n}\r\n", Ve = "// Solid cells: one bit per field cell of every brick with a slot, at the slot's place in\r\n// the pool (fluid-allocation.wgsl buildSolids), so a solid test is a single read. Colliders are drawn\r\n// into them; the ground is the half-space below world y = 0, in whole cells. Cells of\r\n// bricks without a slot are open.\r\n@group(0) @binding(71) var<storage, read> solids: array<u32>;\r\n// The field cell holding world position `w`. On a coarser velocity grid a velocity cell's\r\n// center lies exactly on a corner shared by field cells; the quarter-cell bias picks the\r\n// same one in the fluid solver and the pressure solver, whatever the rounding.\r\nfn fieldCell(w: vec3f) -> vec3i {\r\n  return vec3i(floor(w / u.fieldGrid.xyz + .25));\r\n}\r\n\r\n// Whether field cell `c` is solid. `u.counts.y` counts the colliders, `u.counts.w` turns\r\n// the ground on.\r\nfn solidCell(c: vec3i) -> bool {\r\n  if u.counts.w > .5 && c.y < 0 {\r\n    return true;\r\n  }\r\n  if u.counts.y == 0.0 {\r\n    return false;\r\n  }\r\n  let shift = u32(u.pool.w);\r\n  let page = brickPage(c >> vec3u(shift));\r\n  if page < 0 {\r\n    return false;\r\n  }\r\n  let local = vec3u(c & vec3i((1 << shift) - 1));\r\n  let bit = (((local.z << shift) | local.y) << shift) | local.x;\r\n  let words = 1u << (3u * shift - 5u);\r\n  return ((solids[poolSlot(page, u.pool.xy) * words + (bit >> 5u)] >> (bit & 31u)) & 1u) != 0u;\r\n}\r\n\r\n// Whether world position `w` lies in a solid cell.\r\nfn solidAt(w: vec3f) -> bool {\r\n  return solidCell(fieldCell(w));\r\n}\r\n", He = [
	"fluid-common.wgsl",
	"fluid-sampling.wgsl",
	"fluid-sources.wgsl",
	"fluid-advection.wgsl",
	"fluid-velocity-transport.wgsl",
	"fluid-forces.wgsl",
	"fluid-scalar-transport.wgsl",
	"fluid-field-evolution.wgsl",
	"fluid-content.wgsl",
	"fluid-allocation.wgsl",
	"fluid-zeroing.wgsl",
	"fluid-pool-growth.wgsl"
], Ue = /* #__PURE__ */ Object.assign({
	"./shaders/fluid-advection.wgsl": we,
	"./shaders/fluid-allocation.wgsl": Te,
	"./shaders/fluid-common.wgsl": Ee,
	"./shaders/fluid-content.wgsl": De,
	"./shaders/fluid-field-evolution.wgsl": Oe,
	"./shaders/fluid-forces.wgsl": ke,
	"./shaders/fluid-pool-growth.wgsl": Ae,
	"./shaders/fluid-pressure-buffers.wgsl": je,
	"./shaders/fluid-sampling.wgsl": Me,
	"./shaders/fluid-scalar-transport.wgsl": Ne,
	"./shaders/fluid-sources.wgsl": Pe,
	"./shaders/fluid-velocity-transport.wgsl": Fe,
	"./shaders/fluid-zeroing.wgsl": Ie
}), We = He.map((e) => Ue[`./shaders/${e}`]).join("\n"), Ge = (e) => e.features.has("shader-f16") ? 2 : 4, Ke = (e, t) => e.features.has("shader-f16") ? t : t.replace("enable f16;", "alias f16 = f32; alias vec2h = vec2f; alias vec3h = vec3f; alias vec4h = vec4f;").replace(/\b(\d+(?:\.\d+)?)h\b/g, "$1f"), qe = je + j + M + Be + Ve + Re + We + ze + Le, Je = qe.replace("var outputScalarDonors: texture_storage_3d<rgba32uint, write>", "var outputScalarDonors: texture_storage_3d<r32uint, write>"), Ye = "enable f16;\r\n// Geometric multigrid for the pressure on the velocity grid: weighted Jacobi smoothing,\r\n// residual restriction and trilinear correction. Levels are stored only where there are\r\n// bricks. Each brick holds successive levels down to 2³ velocity cells. The next\r\n// three levels hold 4³, 2³ and one cell in each tile of 4x4x4 bricks (tiles.wgsl).\r\n// Level cells span `2^level` finest velocity cells on each axis.\r\n// Values are half precision; loads promote to f32 and only stores round.\r\n// Per dispatch: the input, output and coarse levels and the bottom solve's iterations;\r\n// the brick ids and how the brick list is read (bricks.w: words per entry, or 0 for every\r\n// brick id); the tile slots.\r\nstruct Dimensions {\r\n  levels: vec4u,\r\n  bricks: vec4u,\r\n  tiles: vec4u\r\n};\r\n\r\n@group(0) @binding(6) var<uniform> dimensions: Dimensions;\r\nfn inputLevel() -> u32 {\r\n  return dimensions.levels.x;\r\n}\r\n\r\nfn outputLevel() -> u32 {\r\n  return dimensions.levels.y;\r\n}\r\n\r\nfn coarseLevel() -> u32 {\r\n  return dimensions.levels.z;\r\n}\r\n\r\n// The fluid solver's parameters for the velocity grid (fluid-common.wgsl).\r\nstruct Params {\r\n  grid: vec4f,\r\n  forces: vec4f,\r\n  dynamics: vec4f,\r\n  noise: vec4f,\r\n  counts: vec4f,\r\n  velocityGrid: vec4f,\r\n  fieldGrid: vec4f,\r\n  pool: vec4f,\r\n  bricks: vec4f,\r\n};\r\n\r\n@group(0) @binding(0) var<uniform> u: Params;\r\n@group(0) @binding(1) var<storage, read> pressure: array<f16>;\r\n@group(0) @binding(2) var<storage, read> rhs: array<f16>;\r\n@group(0) @binding(3) var<storage, read> coarse: array<f16>;\r\n@group(0) @binding(4) var<storage, read_write> outputPressure: array<f16>;\r\n@group(0) @binding(11) var<storage, read_write> coarseFirst: array<f16>;\r\n@group(0) @binding(8) var<storage, read> topology: array<u32>;\r\n@group(0) @binding(9) var<storage, read> coarseTopology: array<u32>;\r\n@group(0) @binding(10) var<storage, read_write> outputTopology: array<u32>;\r\n// The listed bricks, or the bricks zeroed this step (fluid-zeroing.wgsl). Pages and whether bricks\r\n// compute come from the tile directory (tiles.wgsl).\r\n@group(0) @binding(12) var<storage, read> brickList: array<u32>;\r\n// Finest velocity cells per brick side, as a power of two.\r\nfn velocityBrickShift() -> u32 {\r\n  return u32(u.velocityGrid.w);\r\n}\r\n\r\nfn levelShift(level: u32) -> u32 {\r\n  if level < velocityBrickShift() {\r\n    return velocityBrickShift() - level;\r\n  }\r\n  return velocityBrickShift() + 2u - level;\r\n}\r\n\r\nfn levelSide(level: u32) -> u32 {\r\n  return 1u << levelShift(level);\r\n}\r\n\r\n// Where a level stores cell `p`: in a brick slot until one cell covers a whole brick,\r\n// then in a tile. -1 without storage.\r\nfn cellAddress(p: vec3i, level: u32) -> i32 {\r\n  let shift = levelShift(level);\r\n  let side = 1u << shift;\r\n  let local = vec3u(p & vec3i(i32(side) - 1));\r\n  var owner: u32;\r\n  if level < velocityBrickShift() {\r\n    let page = brickPage(p >> vec3u(shift));\r\n    if page < 0 {\r\n      return -1;\r\n    }\r\n    owner = poolSlot(page, u.pool.xy);\r\n  } else {\r\n    let tile = tileAt(p >> vec3u(shift));\r\n    if tile < 0 {\r\n      return -1;\r\n    }\r\n    owner = u32(tile);\r\n  }\r\n  return i32(owner * side * side * side + (local.z * side + local.y) * side + local.x);\r\n}\r\n\r\nfn brickActive(b: vec3i) -> bool {\r\n  return entryComputes(brickEntry(b));\r\n}\r\n\r\n// Pressure unknowns. A finest-level cell needs its own brick and the bricks of its\r\n// negative neighbors active, so projection updates all six of its faces. A coarse cell\r\n// is an unknown only when every finest cell under it is one, which keeps each level's\r\n// open boundary where the finest level has it (McAdams et al. 2010). All other cells\r\n// hold zero pressure, an open boundary for their neighbors. Below the ground is solid, so\r\n// no brick there needs to compute.\r\nfn activeCell(p: vec3i, level: u32) -> bool {\r\n  // A tile level's cell covers whole bricks: each one's record says whether all its cells are.\r\n  if level >= velocityBrickShift() {\r\n    let n = 1 << (level - velocityBrickShift());\r\n    for (var z = 0; z < n; z++) {\r\n      for (var y = 0; y < n; y++) {\r\n        for (var x = 0; x < n; x++) {\r\n          let id = brickId(p * n + vec3i(x, y, z));\r\n          if id < 0 || entryById(u32(id)) < 0 || recordWord(u32(id), BRICK_PRESSURE_FLAG) == 0 {\r\n            return false;\r\n          }\r\n        }\r\n      }\r\n    }\r\n    return true;\r\n  }\r\n  let span = 1 << level;\r\n  var lo = (p * span - 1) >> vec3u(velocityBrickShift());\r\n  if u.counts.w > .5 {\r\n    lo.y = max(lo.y, 0);\r\n  }\r\n  let hi = (p * span + span - 1) >> vec3u(velocityBrickShift());\r\n  for (var z = lo.z; z <= hi.z; z++) {\r\n    for (var y = lo.y; y <= hi.y; y++) {\r\n      for (var x = lo.x; x <= hi.x; x++) {\r\n        if !brickActive(vec3i(x, y, z)) {\r\n          return false;\r\n        }\r\n      }\r\n    }\r\n  }\r\n  return true;\r\n}\r\n\r\n// A brick has a slot only while it computes (fluid-allocation.wgsl allocateBricks).\r\nfn readPressure(p: vec3i) -> f32 {\r\n  let a = cellAddress(p, inputLevel());\r\n  if a < 0 {\r\n    return 0.0;\r\n  }\r\n  return f32(pressure[a]);\r\n}\r\n\r\nfn readRhs(p: vec3i) -> f32 {\r\n  let a = cellAddress(p, inputLevel());\r\n  if a < 0 {\r\n    return 0.0;\r\n  }\r\n  return f32(rhs[a]);\r\n}\r\n\r\nfn readCoarse(p: vec3i) -> f32 {\r\n  let a = cellAddress(p, coarseLevel());\r\n  if a < 0 {\r\n    return 0.0;\r\n  }\r\n  return f32(coarse[a]);\r\n}\r\n\r\nfn writePressure(p: vec3i, value: f32) {\r\n  let a = cellAddress(p, outputLevel());\r\n  if a >= 0 {\r\n    outputPressure[a] = f16(value);\r\n  }\r\n}\r\n\r\n// Stored flags are one byte per cell, four cells per word in storage order.\r\n// Bits 0..5 mark sides that are not blocked and bit 6 marks a solid cell.\r\nconst STORED_SOLID = 64u;\r\nfn storedFlags(word: u32, address: u32) -> u32 {\r\n  return (word >> ((address & 3u) * 8u)) & 0xffu;\r\n}\r\n\r\n// Expanded flags: bits 0..5 are open sides and bit 10 is solid. An open side's neighbor\r\n// may hold no storage; it reads zero pressure, like every cell that is not an unknown.\r\nconst SOLID = 1024u;\r\nfn expandFlags(stored: u32) -> u32 {\r\n  if (stored & STORED_SOLID) != 0u {\r\n    return SOLID;\r\n  }\r\n  return stored & 63u;\r\n}\r\n\r\nfn flagsAt(p: vec3i) -> u32 {\r\n  let a = cellAddress(p, inputLevel());\r\n  if a < 0 {\r\n    return SOLID;\r\n  }\r\n  return expandFlags(storedFlags(topology[u32(a) >> 2u], u32(a)));\r\n}\r\n\r\nfn coarseSolid(p: vec3i) -> bool {\r\n  let a = cellAddress(p, coarseLevel());\r\n  if a < 0 {\r\n    return false;\r\n  }\r\n  return (storedFlags(coarseTopology[u32(a) >> 2u], u32(a)) & STORED_SOLID) != 0u;\r\n}\r\n\r\nconst OFFSETS = array<vec3i, 6>(vec3i(1, 0, 0),\r\n  vec3i(-1, 0, 0),\r\n  vec3i(0, 1, 0),\r\n  vec3i(0, -1, 0),\r\n  vec3i(0, 0, 1),\r\n  vec3i(0, 0, -1));\r\n// Whether a level's cell is solid: its center's field cell, as the fluid solver tests it.\r\nfn blockedAt(p: vec3i, level: u32) -> bool {\r\n  return solidAt((vec3f(p) + .5) * u.grid.xyz * f32(1u << level));\r\n}\r\n\r\n// Exterior colliders are tested before the ambient outlet, just like the operator.\r\nfn cellTopology(p: vec3i, level: u32) -> u32 {\r\n  if blockedAt(p, level) {\r\n    return STORED_SOLID;\r\n  }\r\n  var flags = 0u;\r\n  for (var side = 0u; side < 6u; side++) {\r\n    if !blockedAt(p + OFFSETS[side], level) {\r\n      flags |= 1u << side;\r\n    }\r\n  }\r\n  return flags;\r\n}\r\n\r\n// The brick whose slot levels a topology dispatch builds, and its slot: from the list,\r\n// or every brick id; the slot is -1 without one. A brick freed this step has none, and\r\n// may have passed its slot to a fresh brick on the same list.\r\nstruct TopologyBrick {\r\n  brick: vec3i,\r\n  slot: i32\r\n};\r\n\r\nfn topologyBrick(group: vec3u) -> TopologyBrick {\r\n  let stride = dimensions.bricks.w;\r\n  var id: u32;\r\n  if stride == 0u {\r\n    id = group.x + group.y * BRICK_LIST_SPLIT;\r\n    if id >= dimensions.bricks.x || tileRecord(id >> 6u).w == 0 {\r\n      return TopologyBrick(vec3i(0), -1);\r\n    }\r\n  } else {\r\n    let index = listedBrick(group);\r\n    if index >= brickList[0] {\r\n      return TopologyBrick(vec3i(0), -1);\r\n    }\r\n    id = brickList[1u + stride * index];\r\n  }\r\n  let page = entryPage(entryById(id));\r\n  if page < 0 {\r\n    return TopologyBrick(vec3i(0), -1);\r\n  }\r\n  return TopologyBrick(brickOf(id), i32(poolSlot(page, u.pool.xy)));\r\n}\r\n\r\n// One workgroup builds a brick's flags at the output level, a whole word per invocation.\r\n@compute @workgroup_size(64)\r\nfn buildBrickTopology(@builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_index) lane: u32) {\r\n  let brick = topologyBrick(group);\r\n  if brick.slot < 0 {\r\n    return;\r\n  }\r\n  let level = outputLevel();\r\n  let side = levelSide(level);\r\n  let cells = side * side * side;\r\n  for (var word = lane; word * 4u < cells; word += 64u) {\r\n    var packed = 0u;\r\n    for (var k = 0u; k < 4u; k++) {\r\n      let offset = word * 4u + k;\r\n      let local = vec3u(offset % side, (offset / side) % side, offset / (side * side));\r\n      packed |= cellTopology(brick.brick * i32(side) + vec3i(local), level) << (k * 8u);\r\n    }\r\n    outputTopology[u32(brick.slot) * cells / 4u + word] = packed;\r\n  }\r\n}\r\n\r\n// Every tile slot's flags at the output level, a whole word per invocation.\r\n@compute @workgroup_size(256)\r\nfn buildTileTopology(@builtin(global_invocation_id) id: vec3u) {\r\n  let level = outputLevel();\r\n  let side = levelSide(level);\r\n  let cells = side * side * side;\r\n  let total = dimensions.tiles.x * cells;\r\n  if id.x * 4u >= total {\r\n    return;\r\n  }\r\n  var packed = 0u;\r\n  for (var k = 0u; k < 4u; k++) {\r\n    let address = id.x * 4u + k;\r\n    if address >= total {\r\n      break;\r\n    }\r\n    let tile = tileRecord(address / cells);\r\n    if tile.w == 0 {\r\n      continue;\r\n    }\r\n    let offset = address % cells;\r\n    let local = vec3u(offset % side, (offset / side) % side, offset / (side * side));\r\n    packed |= cellTopology(tile.xyz * i32(side) + vec3i(local), level) << (k * 8u);\r\n  }\r\n  outputTopology[id.x] = packed;\r\n}\r\n\r\nfn axisDiagonal(flags: u32, side: u32) -> f32 {\r\n  return f32((flags >> side) & 1u) + f32((flags >> (side + 1u)) & 1u);\r\n}\r\n\r\nfn axisWeights() -> vec3f {\r\n  let inverseSpacing = 1.0 / u.grid.xyz;\r\n  let reference = 1.0 / max(inverseSpacing.x, max(inverseSpacing.y, inverseSpacing.z));\r\n  let normalized = reference * inverseSpacing;\r\n  return normalized * normalized;\r\n}\r\n\r\n// Where a level keeps a cell that has storage, found once: its address, the first address\r\n// of its brick or tile, and its place there. Neighbors in the same brick or tile are then\r\n// read without another page lookup, and without checking the brick computes: callers\r\n// reach them only from an unknown, whose brick computes, or on the tile levels.\r\nstruct PressureCellAddress {\r\n  address: u32,\r\n  origin: u32,\r\n  local: vec3u,\r\n  side: u32\r\n};\r\n\r\nfn pressureCellAddress(p: vec3i, level: u32) -> PressureCellAddress {\r\n  let side = levelSide(level);\r\n  let local = vec3u(p & vec3i(i32(side) - 1));\r\n  let address = u32(cellAddress(p, level));\r\n  return PressureCellAddress(address,\r\n    address - (local.z * side + local.y) * side - local.x,\r\n    local,\r\n    side);\r\n}\r\n\r\nfn nearPressure(here: PressureCellAddress, p: vec3i, side: u32, level: u32) -> f32 {\r\n  let q = vec3i(here.local) + OFFSETS[side];\r\n  if all(q >= vec3i(0)) && all(q < vec3i(i32(here.side))) {\r\n    let c = vec3u(q);\r\n    return f32(pressure[here.origin + (c.z * here.side + c.y) * here.side + c.x]);\r\n  }\r\n  return readPressure(p + OFFSETS[side]);\r\n}\r\n\r\nfn flagsHere(here: PressureCellAddress) -> u32 {\r\n  return expandFlags(storedFlags(topology[here.address >> 2u], here.address));\r\n}\r\n\r\n// Whether a cell with storage is an unknown. In a brick that computes, a cell past the\r\n// first layer on every axis needs no other brick (activeCell).\r\nfn unknownHere(here: PressureCellAddress, p: vec3i, level: u32, computing: bool) -> bool {\r\n  if computing && level < velocityBrickShift() && all(here.local > vec3u(0)) {\r\n    return true;\r\n  }\r\n  return activeCell(p, level);\r\n}\r\n\r\nfn nearValue(here: PressureCellAddress, p: vec3i, flags: u32, side: u32, level: u32) -> f32 {\r\n  if (flags & (1u << side)) == 0u {\r\n    return 0;\r\n  }\r\n  return nearPressure(here, p, side, level);\r\n}\r\n\r\n// The cached flags preserve zero-flux solids and half-cell ambient outlets.\r\n// The diagonal uses per-axis cell spacing.\r\nfn stencil(here: PressureCellAddress, p: vec3i, flags: u32, level: u32) -> vec2f {\r\n  let weights = axisWeights();\r\n  let sum = weights.x * (nearValue(here,\r\n      p,\r\n      flags,\r\n      0u,\r\n      level) + nearValue(here,\r\n      p,\r\n      flags,\r\n      1u,\r\n      level)) + weights.y * (nearValue(here,\r\n      p,\r\n      flags,\r\n      2u,\r\n      level) + nearValue(here,\r\n      p,\r\n      flags,\r\n      3u,\r\n      level)) + weights.z * (nearValue(here,\r\n      p,\r\n      flags,\r\n      4u,\r\n      level) + nearValue(here,\r\n      p,\r\n      flags,\r\n      5u,\r\n      level));\r\n  let diagonal = weights.x * axisDiagonal(flags,\r\n    0u) + weights.y * axisDiagonal(flags,\r\n    2u) + weights.z * axisDiagonal(flags,\r\n    4u);\r\n  return vec2f(sum, diagonal);\r\n}\r\n\r\n// Cells of the dispatch. Level 0 uses 128-cell chunks; coarser brick levels use\r\n// 64-cell chunks, packing eight 2³-cell bricks into a group. Tile levels use one\r\n// workgroup per tile slot. `computing` marks dispatches over computing bricks. The\r\n// brick or tile becomes home (tiles.wgsl); a workgroup inside one brick shares its record.\r\n// Every lane must call these, before any return.\r\nstruct LevelCell {\r\n  id: vec3i,\r\n  valid: bool\r\n};\r\n\r\n// Listed brick `index` becomes home, if listed; `whole` when it fills the workgroup.\r\nfn enterListed(index: u32, lane: u32, whole: bool) -> bool {\r\n  let listed = index < brickList[0];\r\n  var id = 0u;\r\n  if listed {\r\n    id = brickList[index + 1u];\r\n  }\r\n  loadHomeRecord(id, lane, listed && whole);\r\n  if !listed {\r\n    return false;\r\n  }\r\n  enterBrick(id, true);\r\n  home.inWorkgroup = whole;\r\n  return true;\r\n}\r\n\r\nfn fineCell(group: vec3u, local: vec3u) -> LevelCell {\r\n  let lane = (local.z * 4u + local.y) * 8u + local.x;\r\n  if !enterListed(listedBrick(group), lane, true) {\r\n    return LevelCell(vec3i(0), false);\r\n  }\r\n  let side = levelSide(0u);\r\n  let index = group.x * 128u + lane;\r\n  let offset = vec3u(index % side, (index / side) % side, index / (side * side));\r\n  return LevelCell(home.brick * i32(side) + vec3i(offset), index < side * side * side);\r\n}\r\n\r\nfn brickCell(group: vec3u, lane: u32, level: u32) -> LevelCell {\r\n  let side = levelSide(level);\r\n  let cells = side * side * side;\r\n  let whole = cells >= 64u;\r\n  var index = listedBrick(group);\r\n  var offset = group.x * 64u + lane;\r\n  if !whole {\r\n    index = index * 8u + lane / 8u;\r\n    offset = lane % 8u;\r\n  }\r\n  if !enterListed(index, lane, whole) {\r\n    return LevelCell(vec3i(0), false);\r\n  }\r\n  let local = vec3u(offset % side, (offset / side) % side, offset / (side * side));\r\n  return LevelCell(home.brick * i32(side) + vec3i(local), offset < cells);\r\n}\r\n\r\nfn tileCell(group: vec3u, lane: u32, level: u32) -> LevelCell {\r\n  let side = levelSide(level);\r\n  if lane >= side * side * side || tileRecord(group.x).w == 0 {\r\n    return LevelCell(vec3i(0), false);\r\n  }\r\n  enterTile(group.x);\r\n  let local = vec3u(lane % side, (lane / side) % side, lane / (side * side));\r\n  return LevelCell(home.tileCoord * i32(side) + vec3i(local), true);\r\n}\r\n\r\nfn relaxCell(p: vec3i, computing: bool) {\r\n  let level = outputLevel();\r\n  let here = pressureCellAddress(p, level);\r\n  let flags = flagsHere(here);\r\n  if (flags & SOLID) != 0u || !unknownHere(here, p, level, computing) {\r\n    outputPressure[here.address] = 0h;\r\n    return;\r\n  }\r\n  let coefficients = stencil(here, p, flags, level);\r\n  let candidate = (coefficients.x - f32(rhs[here.address])) / max(coefficients.y, 1e-12);\r\n  outputPressure[here.address] = f16(mix(f32(pressure[here.address]), candidate, .8));\r\n}\r\n\r\n// The first finest-grid Jacobi iteration starts from zero every timestep. Its\r\n// pressure neighbors and center are all zero, so initialize the iterate directly\r\n// from the RHS and diagonal. This replaces a full-capacity reset and its following\r\n// relaxation without changing the arithmetic or half-precision rounding.\r\n@compute @workgroup_size(8, 4, 4)\r\nfn initializePressure(@builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_id) local: vec3u) {\r\n  let cell = fineCell(group, local);\r\n  if !cell.valid {\r\n    return;\r\n  }\r\n  let level = outputLevel();\r\n  let here = pressureCellAddress(cell.id, level);\r\n  let flags = flagsHere(here);\r\n  var first = 0.0;\r\n  if (flags & SOLID) == 0u && unknownHere(here, cell.id, level, true) {\r\n    let weights = axisWeights();\r\n    let diagonal = weights.x * axisDiagonal(flags,\r\n      0u) + weights.y * axisDiagonal(flags,\r\n      2u) + weights.z * axisDiagonal(flags,\r\n      4u);\r\n    first = mix(0.0, (0.0 - f32(rhs[here.address])) / max(diagonal, 1e-12), .8);\r\n  }\r\n  outputPressure[here.address] = f16(first);\r\n}\r\n\r\n@compute @workgroup_size(8, 4, 4)\r\nfn relaxBricks(@builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_id) local: vec3u) {\r\n  let cell = fineCell(group, local);\r\n  if cell.valid {\r\n    relaxCell(cell.id, true);\r\n  }\r\n}\r\n\r\n@compute @workgroup_size(64)\r\nfn relaxCoarseBricks(@builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_index) lane: u32) {\r\n  let cell = brickCell(group, lane, outputLevel());\r\n  if cell.valid {\r\n    relaxCell(cell.id, true);\r\n  }\r\n}\r\n\r\n@compute @workgroup_size(64)\r\nfn relaxTiles(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_index) lane: u32) {\r\n  let cell = tileCell(group, lane, outputLevel());\r\n  if cell.valid {\r\n    relaxCell(cell.id, false);\r\n  }\r\n}\r\n\r\n// The bottom level, one cell per tile: up to 256 tile slots fit this shared array, and one\r\n// workgroup runs every iteration, a tile slot per lane. Every lane reaches both barriers,\r\n// including lanes past the tiles and solid cells. Round each iterate just like the f16\r\n// ping-pong storage.\r\nvar<workgroup> coarsePressure: array<f32, 256>;\r\nfn sharedNeighbor(lane: u32, flags: u32, side: u32) -> f32 {\r\n  if (flags & (1u << side)) == 0u {\r\n    return 0.0;\r\n  }\r\n  let neighbor = tileNeighbor(lane, neighborIndex(OFFSETS[side]));\r\n  if neighbor < 0 {\r\n    return 0.0;\r\n  }\r\n  return coarsePressure[neighbor];\r\n}\r\n\r\n@compute @workgroup_size(256)\r\nfn relaxCoarse(@builtin(local_invocation_index) lane: u32) {\r\n  let valid = lane < dimensions.tiles.x && tileRecord(lane).w != 0;\r\n  var p = vec3i(0);\r\n  if valid {\r\n    enterTile(lane);\r\n    p = home.tileCoord;\r\n  }\r\n  var flags = SOLID;\r\n  var source = 0.0;\r\n  var value = 0.0;\r\n  if valid && activeCell(p, outputLevel()) {\r\n    flags = flagsAt(p);\r\n    source = readRhs(p);\r\n    value = readPressure(p);\r\n  }\r\n  coarsePressure[lane] = value;\r\n  workgroupBarrier();\r\n  for (var iteration = 0u; iteration < dimensions.levels.w; iteration++) {\r\n    var next = 0.0;\r\n    if valid && (flags & SOLID) == 0u {\r\n      let weights = axisWeights();\r\n      let sum = weights.x * (sharedNeighbor(lane,\r\n          flags,\r\n          0u) + sharedNeighbor(lane,\r\n          flags,\r\n          1u)) + weights.y * (sharedNeighbor(lane,\r\n          flags,\r\n          2u) + sharedNeighbor(lane,\r\n          flags,\r\n          3u)) + weights.z * (sharedNeighbor(lane,\r\n          flags,\r\n          4u) + sharedNeighbor(lane,\r\n          flags,\r\n          5u));\r\n      let diagonal = weights.x * axisDiagonal(flags,\r\n        0u) + weights.y * axisDiagonal(flags,\r\n        2u) + weights.z * axisDiagonal(flags,\r\n        4u);\r\n      let candidate = (sum - source) / max(diagonal, 1e-12);\r\n      next = quantizeToF16(mix(value, candidate, .8));\r\n    }\r\n    workgroupBarrier();\r\n    coarsePressure[lane] = next;\r\n    value = next;\r\n    workgroupBarrier();\r\n  }\r\n  if valid {\r\n    writePressure(p, value);\r\n  }\r\n}\r\n\r\nfn restrictCell(id: vec3i, computing: bool) {\r\n  let fine = inputLevel();\r\n  var residual = 0.0;\r\n  // A coarse cell is an unknown exactly when its eight fine cells are (activeCell).\r\n  var everyUnknown = true;\r\n  for (var z = 0; z < 2; z++) {\r\n    for (var y = 0; y < 2; y++) {\r\n      for (var x = 0; x < 2; x++) {\r\n        let p = id * 2 + vec3i(x, y, z);\r\n        // On the brick levels the fine cells lie in the coarse cell's brick, which computes.\r\n        var unknown = computing && fine < velocityBrickShift() && all((p & vec3i(i32(levelSide(fine)) - 1)) > vec3i(0));\r\n        if !unknown {\r\n          unknown = activeCell(p, fine);\r\n        }\r\n        everyUnknown = everyUnknown && unknown;\r\n        if unknown {\r\n          let here = pressureCellAddress(p, fine);\r\n          let flags = flagsHere(here);\r\n          if (flags & SOLID) == 0u {\r\n            let coefficients = stencil(here, p, flags, fine);\r\n            residual += f32(rhs[here.address]) - (coefficients.x - coefficients.y * f32(pressure[here.address]));\r\n          }\r\n        }\r\n      }\r\n    }\r\n  }\r\n  // Coarse cells are twice as wide: h_coarse^2 / h_fine^2 = 4.\r\n  let rhs = residual * .5;\r\n  let level = outputLevel();\r\n  let out = pressureCellAddress(id, level);\r\n  outputPressure[out.address] = f16(rhs);\r\n  // The coarse level's first Jacobi iterate from a zero guess, as relaxCell computes it:\r\n  // every neighbor holds zero, so only the cell's own right-hand side contributes.\r\n  var first = 0.0;\r\n  if everyUnknown {\r\n    let flags = expandFlags(storedFlags(coarseTopology[out.address >> 2u], out.address));\r\n    if (flags & SOLID) == 0u {\r\n      let weights = axisWeights();\r\n      let diagonal = weights.x * axisDiagonal(flags,\r\n        0u) + weights.y * axisDiagonal(flags,\r\n        2u) + weights.z * axisDiagonal(flags,\r\n        4u);\r\n      first = mix(0.0, (0.0 - f32(f16(rhs))) / max(diagonal, 1e-12), .8);\r\n    }\r\n  }\r\n  coarseFirst[out.address] = f16(first);\r\n}\r\n\r\n@compute @workgroup_size(64)\r\nfn restrictBricks(@builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_index) lane: u32) {\r\n  let cell = brickCell(group, lane, outputLevel());\r\n  if cell.valid {\r\n    restrictCell(cell.id, true);\r\n  }\r\n}\r\n\r\n@compute @workgroup_size(64)\r\nfn restrictTiles(@builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_index) lane: u32) {\r\n  let cell = tileCell(group, lane, outputLevel());\r\n  if cell.valid {\r\n    restrictCell(cell.id, false);\r\n  }\r\n}\r\n\r\n// Solid cells have no pressure unknown. Interpolate Neumann ghost values from\r\n// adjacent fluid cells instead of treating stored solid zeros as a pressure sink. Below\r\n// the ground, the first layer mirrors: no flux through the floor.\r\nfn coarseValue(p: vec3i) -> f32 {\r\n  let ground = select(-0x7fffffff, 0, u.counts.w > .5);\r\n  let c = vec3i(p.x, max(p.y, ground), p.z);\r\n  if !coarseSolid(c) {\r\n    return readCoarse(c);\r\n  }\r\n  var sum = 0.0;\r\n  var count = 0.0;\r\n  for (var axis = 0u; axis < 3u; axis++) {\r\n    for (var side = -1; side <= 1; side += 2) {\r\n      var offset = vec3i(0);\r\n      offset[axis] = side;\r\n      var q = c + offset;\r\n      q.y = max(q.y, ground);\r\n      if !coarseSolid(q) {\r\n        sum += readCoarse(q);\r\n        count += 1.0;\r\n      }\r\n    }\r\n  }\r\n  return sum / max(count, 1.0);\r\n}\r\n\r\n// The coarse cells around a fine cell of a computing brick: on a brick level, those in the\r\n// same brick are read without a page lookup.\r\nstruct CoarseStencil {\r\n  origin: u32,\r\n  corner: vec3i,\r\n  side: u32,\r\n  near: bool\r\n};\r\n\r\nfn coarsePlace(here: PressureCellAddress,\r\n  p: vec3i,\r\n  level: u32,\r\n  computing: bool) -> CoarseStencil {\r\n  if !computing || level + 1u >= velocityBrickShift() {\r\n    return CoarseStencil(0u, vec3i(0), 0u, false);\r\n  }\r\n  let side = here.side / 2u;\r\n  let slot = here.origin / (here.side * here.side * here.side);\r\n  let corner = (p >> vec3u(countTrailingZeros(here.side))) * i32(side);\r\n  return CoarseStencil(slot * side * side * side, corner, side, true);\r\n}\r\n\r\nfn coarseAt(home: CoarseStencil, c: vec3i) -> f32 {\r\n  if home.near {\r\n    let q = c - home.corner;\r\n    if all(q >= vec3i(0)) && all(q < vec3i(i32(home.side))) {\r\n      let l = vec3u(q);\r\n      return f32(coarse[home.origin + (l.z * home.side + l.y) * home.side + l.x]);\r\n    }\r\n  }\r\n  return readCoarse(c);\r\n}\r\n\r\nfn prolongateCell(p: vec3i, computing: bool) {\r\n  let level = outputLevel();\r\n  let here = pressureCellAddress(p, level);\r\n  let flags = flagsHere(here);\r\n  if (flags & SOLID) != 0u || !unknownHere(here, p, level, computing) {\r\n    outputPressure[here.address] = 0h;\r\n    return;\r\n  }\r\n  let q = (vec3f(p) + .5) * .5 - .5;\r\n  let i = vec3i(floor(q));\r\n  let f = fract(q);\r\n  // Ordinary coarse cells need no ghost extrapolation or collider tests.\r\n  // Keep the original interpolation order and the full boundary path.\r\n  var correction: f32;\r\n  if u.counts.y == 0 && (u.counts.w == 0 || i.y >= 0) {\r\n    let home = coarsePlace(here, p, level, computing);\r\n    correction = mix(mix(mix(coarseAt(home, i), coarseAt(home, i + vec3i(1, 0, 0)), f.x), mix(coarseAt(home, i + vec3i(0, 1, 0)), coarseAt(home, i + vec3i(1, 1, 0)), f.x), f.y),\r\n      mix(mix(coarseAt(home, i + vec3i(0, 0, 1)), coarseAt(home, i + vec3i(1, 0, 1)), f.x),\r\n        mix(coarseAt(home, i + vec3i(0, 1, 1)), coarseAt(home, i + vec3i(1, 1, 1)), f.x),\r\n        f.y),\r\n      f.z);\r\n  } else {\r\n    correction = mix(mix(mix(coarseValue(i), coarseValue(i + vec3i(1, 0, 0)), f.x), mix(coarseValue(i + vec3i(0, 1, 0)), coarseValue(i + vec3i(1, 1, 0)), f.x), f.y),\r\n      mix(mix(coarseValue(i + vec3i(0, 0, 1)), coarseValue(i + vec3i(1, 0, 1)), f.x),\r\n        mix(coarseValue(i + vec3i(0, 1, 1)), coarseValue(i + vec3i(1, 1, 1)), f.x),\r\n        f.y),\r\n      f.z);\r\n  }\r\n  outputPressure[here.address] = f16(f32(pressure[here.address]) + correction);\r\n}\r\n\r\n@compute @workgroup_size(8, 4, 4)\r\nfn prolongateBricks(@builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_id) local: vec3u) {\r\n  let cell = fineCell(group, local);\r\n  if cell.valid {\r\n    prolongateCell(cell.id, true);\r\n  }\r\n}\r\n\r\n@compute @workgroup_size(64)\r\nfn prolongateCoarseBricks(@builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_index) lane: u32) {\r\n  let cell = brickCell(group, lane, outputLevel());\r\n  if cell.valid {\r\n    prolongateCell(cell.id, true);\r\n  }\r\n}\r\n\r\n@compute @workgroup_size(64)\r\nfn prolongateTiles(@builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_index) lane: u32) {\r\n  let cell = tileCell(group, lane, outputLevel());\r\n  if cell.valid {\r\n    prolongateCell(cell.id, false);\r\n  }\r\n}\r\n", Xe = {
	initializePressure: [
		0,
		2,
		4,
		6,
		8,
		12,
		63,
		64,
		65,
		66
	],
	relaxBricks: [
		0,
		1,
		2,
		4,
		6,
		8,
		12,
		63,
		64,
		65,
		66
	],
	relaxCoarseBricks: [
		0,
		1,
		2,
		4,
		6,
		8,
		12,
		63,
		64,
		65,
		66
	],
	relaxTiles: [
		0,
		1,
		2,
		4,
		6,
		8,
		63,
		64,
		65,
		66
	],
	relaxCoarse: [
		0,
		1,
		2,
		4,
		6,
		8,
		63,
		64,
		65,
		66
	],
	restrictBricks: [
		0,
		1,
		2,
		4,
		6,
		8,
		9,
		11,
		12,
		63,
		64,
		65,
		66
	],
	restrictTiles: [
		0,
		1,
		2,
		4,
		6,
		8,
		9,
		11,
		63,
		64,
		65,
		66
	],
	prolongateBricks: [
		0,
		1,
		3,
		4,
		6,
		8,
		9,
		12,
		63,
		64,
		65,
		66
	],
	prolongateCoarseBricks: [
		0,
		1,
		3,
		4,
		6,
		8,
		9,
		12,
		63,
		64,
		65,
		66
	],
	prolongateTiles: [
		0,
		1,
		3,
		4,
		6,
		8,
		9,
		63,
		64,
		65,
		66
	],
	buildBrickTopology: [
		0,
		6,
		10,
		12,
		63,
		64,
		65,
		66,
		71
	],
	buildTileTopology: [
		0,
		6,
		10,
		63,
		64,
		65,
		66,
		71
	]
};
function Ze(e) {
	let t = {
		binding: e,
		visibility: GPUShaderStage.COMPUTE
	};
	return [0, 6].includes(e) ? t.buffer = { type: "uniform" } : [
		4,
		10,
		11
	].includes(e) ? t.buffer = { type: "storage" } : e >= 63 && e <= 66 ? t.texture = {
		sampleType: "sint",
		viewDimension: "2d"
	} : t.buffer = { type: "read-only-storage" }, t;
}
//#endregion
//#region src/engine/PressureSolver.ts
var Qe = 256, $e = 65535, et = class e {
	device;
	uniform;
	pipelines = /* @__PURE__ */ new Map();
	groups = /* @__PURE__ */ new Map();
	uniforms = /* @__PURE__ */ new Map();
	plans = /* @__PURE__ */ new Map();
	levels = [];
	fineTopology;
	brickStorage = [];
	tileStorage = [];
	ids = /* @__PURE__ */ new WeakMap();
	nextId = 0;
	geometryDirty = !0;
	bricks;
	tiles = 0;
	brickLevels;
	bottom;
	cells;
	constructor(e, t, n) {
		this.device = e, this.uniform = t, this.brickLevels = Math.log2(n), this.bottom = this.brickLevels + 2, this.cells = [
			...Array.from({ length: this.brickLevels }, (e, t) => (n / 2 ** t) ** 3),
			64,
			8,
			1
		];
	}
	static async create(t, n, r = 8) {
		let i = new e(t, n, r), a = t.createShaderModule({
			label: "Multigrid pressure solver",
			code: Ke(t, [
				Ye,
				j,
				M,
				Be,
				Ve
			].join("\n"))
		}), o = (await a.getCompilationInfo()).messages.filter((e) => e.type === "error");
		if (o.length) throw Error(o.map((e) => `Pressure WGSL ${e.lineNum}: ${e.message}`).join("\n"));
		return await Promise.all(Object.entries(Xe).map(async ([e, n]) => {
			let r = t.createBindGroupLayout({ entries: n.map(Ze) });
			i.pipelines.set(e, await t.createComputePipelineAsync({
				label: `Multigrid ${e}`,
				layout: t.createPipelineLayout({ bindGroupLayouts: [r] }),
				compute: {
					module: a,
					entryPoint: e
				}
			}));
		})), i;
	}
	invalidateGeometry() {
		this.geometryDirty = !0;
	}
	setBricks(e) {
		let t = this.bricks?.slots;
		this.bricks = e, e.slots !== t && this.allocateBricks(e.slots), e.tiles !== this.tiles && this.allocateTiles(e.tiles), this.resetPlans();
	}
	resetPlans() {
		for (let e of this.uniforms.values()) e.destroy();
		this.uniforms.clear(), this.groups.clear(), this.plans.clear(), this.geometryDirty = !0;
	}
	storage(e, t, n) {
		let r = this.device.createBuffer({
			label: t,
			size: Math.max(4, Math.ceil(n / 4) * 4),
			usage: GPUBufferUsage.STORAGE
		});
		return e.push(r), r;
	}
	level(e, t, n) {
		let r = n * this.cells[t], i = (n) => this.storage(e, `Pressure level ${t} ${n}`, r * Ge(this.device));
		return {
			p: [i("A"), i("B")],
			rhs: i("right-hand side"),
			topology: this.storage(e, `Pressure level ${t} topology`, r),
			current: 0
		};
	}
	allocateBricks(e) {
		for (let e of this.brickStorage) e.destroy();
		this.brickStorage = [], this.fineTopology = this.storage(this.brickStorage, "Pressure level 0 topology", e * this.cells[0]);
		for (let t = 1; t < this.brickLevels; t++) this.levels[t] = this.level(this.brickStorage, t, e);
	}
	allocateTiles(e) {
		for (let e of this.tileStorage) e.destroy();
		this.tileStorage = [];
		for (let t = this.brickLevels; t <= this.bottom; t++) this.levels[t] = this.level(this.tileStorage, t, e);
		this.tiles = e;
	}
	get memoryBytes() {
		return [
			...this.brickStorage,
			...this.tileStorage,
			...this.uniforms.values()
		].reduce((e, t) => e + t.size, 0);
	}
	id(e) {
		let t = this.ids.get(e);
		return t === void 0 && this.ids.set(e, t = this.nextId++), t;
	}
	dimensions(e, t) {
		let n = [...e, t].join("/"), r = this.uniforms.get(n);
		return r || (r = this.device.createBuffer({
			label: `Pressure dimensions ${n}`,
			size: 48,
			usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
		}), this.device.queue.writeBuffer(r, 0, new Uint32Array([
			...e,
			this.tiles * 64,
			0,
			0,
			t,
			this.tiles,
			0,
			0,
			0
		])), this.uniforms.set(n, r)), r;
	}
	prepare(e, t, n, r, i = 1) {
		let a = this.bricks, o = {
			0: this.uniform,
			6: this.dimensions(t, i),
			12: i === 2 ? a.zeroed : a.list,
			71: a.solids,
			63: a.directory.tiles,
			64: a.directory.table,
			65: a.directory.entries,
			66: a.directory.bricks,
			...n
		}, s = Xe[e], c = e + ":" + s.map((e) => this.id(o[e])).join("|"), l = this.pipelines.get(e), u = this.groups.get(c);
		return u || (u = this.device.createBindGroup({
			label: `Multigrid ${e}`,
			layout: l.getBindGroupLayout(0),
			entries: s.map((e) => ({
				binding: e,
				resource: Ze(e).texture ? o[e].createView() : { buffer: o[e] }
			}))
		}), this.groups.set(c, u)), {
			pipeline: l,
			group: u,
			workgroups: r
		};
	}
	topology(e) {
		return e === 0 ? this.fineTopology : this.levels[e].topology;
	}
	buildTopology(e) {
		let t = this.tiles * 64, n = [
			Math.min(t, $e),
			Math.ceil(t / $e),
			1
		];
		for (let t = 0; t < this.brickLevels; t++) e(this.prepare("buildBrickTopology", [
			t,
			t,
			t,
			0
		], { 10: this.topology(t) }, n, 0));
		for (let t = this.brickLevels; t <= this.bottom; t++) e(this.prepare("buildTileTopology", [
			t,
			t,
			t,
			0
		], { 10: this.topology(t) }, [
			Math.ceil(this.tiles * this.cells[t] / 4 / 256),
			1,
			1
		]));
	}
	plan(e) {
		let t = this.bricks, n = [], r = (e) => ({
			buffer: t.dispatch,
			offset: e
		}), i = (e, n) => e === "initializePressure" || e === "relaxBricks" || e === "prolongateBricks" ? r(t.offsets.tiles) : e.endsWith("Bricks") ? r(this.cells[n] === 8 ? t.offsets.octets : t.offsets.coarse[n - 1]) : e === "relaxCoarse" ? [
			1,
			1,
			1
		] : [
			this.tiles,
			1,
			1
		], a = (e, t, r) => n.push(this.prepare(e, t, r, i(e, t[1])));
		for (let e = 0; e < this.brickLevels; e++) n.push(this.prepare("buildBrickTopology", [
			e,
			e,
			e,
			0
		], { 10: this.topology(e) }, r(t.offsets.zeroed), 2));
		let o = (e) => e === 0 ? "relaxBricks" : e < this.brickLevels ? "relaxCoarseBricks" : "relaxTiles", s = !0, c = (e, t) => {
			let n = this.levels[e];
			for (let r = 0; r < t; r++) {
				let t = e === 0 && s;
				a(t ? "initializePressure" : o(e), [
					e,
					e,
					e,
					0
				], {
					1: n.p[n.current],
					2: n.rhs,
					4: n.p[1 - n.current],
					8: n.topology
				}), n.current = 1 - n.current, t && (s = !1);
			}
		}, l = (e) => {
			let t = this.levels[e];
			if (e === this.bottom) {
				this.tiles <= Qe ? (a("relaxCoarse", [
					e,
					e,
					e,
					19
				], {
					1: t.p[t.current],
					2: t.rhs,
					4: t.p[1 - t.current],
					8: t.topology
				}), t.current = 1 - t.current) : c(e, 19);
				return;
			}
			c(e, e > 0 ? 2 : 1);
			let n = this.levels[e + 1];
			a(e + 1 < this.brickLevels ? "restrictBricks" : "restrictTiles", [
				e,
				e + 1,
				e + 1,
				0
			], {
				1: t.p[t.current],
				2: t.rhs,
				4: n.rhs,
				8: t.topology,
				9: n.topology,
				11: n.p[1]
			}), n.current = 1, l(e + 1), a(e === 0 ? "prolongateBricks" : e < this.brickLevels ? "prolongateCoarseBricks" : "prolongateTiles", [
				e,
				e,
				e + 1,
				0
			], {
				1: t.p[t.current],
				3: n.p[n.current],
				4: t.p[1 - t.current],
				8: t.topology,
				9: n.topology
			}), t.current = 1 - t.current, c(e, 3);
		};
		for (let t = 0; t < e; t++) l(0);
		return {
			commands: n,
			current: this.levels[0].current
		};
	}
	solve(e, t, n, r) {
		if (!this.bricks) throw Error("Set the bricks before solving.");
		this.levels[0] = {
			p: t,
			rhs: n,
			topology: this.fineTopology,
			current: 0
		};
		let i = A(this.device, e, { label: "Multigrid V-cycles" }), a = ({ pipeline: e, group: t, workgroups: n }) => {
			i.setPipeline(e), i.setBindGroup(0, t), Array.isArray(n) ? i.dispatchWorkgroups(...n) : i.dispatchWorkgroupsIndirect(n.buffer, n.offset);
		};
		this.geometryDirty &&= (this.buildTopology(a), !1);
		let o = `${r}/${this.id(t[0])}/${this.id(t[1])}/${this.id(n)}`, s = this.plans.get(o);
		s || (s = this.plan(r), this.plans.set(o, s));
		for (let e of s.commands) a(e);
		return i.end(), t[s.current];
	}
	dispose() {
		for (let e of [...this.brickStorage, ...this.tileStorage]) e.destroy();
		this.brickStorage = [], this.tileStorage = [], this.levels = [], this.fineTopology = void 0, this.tiles = 0, this.bricks = void 0, this.resetPlans(), this.pipelines.clear();
	}
}, tt = "fn hash(p: vec3f) -> f32 {\r\n  var v = (bitcast<vec3u>(vec3i(p)) & vec3u(15u)) * 1664525u + 1013904223u;\r\n  v.x += v.y * v.z;\r\n  v.y += v.z * v.x;\r\n  v.z += v.x * v.y;\r\n  v ^= v >> vec3u(16u);\r\n  v.x += v.y * v.z;\r\n  v.y += v.z * v.x;\r\n  v.z += v.x * v.y;\r\n  return f32(v.x >> 8u) / 16777216.0;\r\n}\r\n\r\nfn noiseGradient(p: vec3f) -> vec3f {\r\n  let i = floor(p);\r\n  let f = fract(p);\r\n  let s = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);\r\n  let ds = 30.0 * f * f * (f - 1.0) * (f - 1.0);\r\n  let a = hash(i);\r\n  let b = hash(i + vec3f(1, 0, 0));\r\n  let c = hash(i + vec3f(0, 1, 0));\r\n  let d = hash(i + vec3f(1, 1, 0));\r\n  let e = hash(i + vec3f(0, 0, 1));\r\n  let f1 = hash(i + vec3f(1, 0, 1));\r\n  let g = hash(i + vec3f(0, 1, 1));\r\n  let h = hash(i + vec3f(1, 1, 1));\r\n  return vec3f(\r\n    mix(mix(b - a, d - c, s.y), mix(f1 - e, h - g, s.y), s.z),\r\n    mix(mix(c - a, d - b, s.x), mix(g - e, h - f1, s.x), s.z),\r\n    mix(mix(e - a, f1 - b, s.x), mix(g - c, h - d, s.x), s.y)\r\n  ) * ds;\r\n}\r\n\r\n@group(0) @binding(0) var outputNoise: texture_storage_3d<rgba16float, write>;\r\n@compute @workgroup_size(8, 4, 4)\r\nfn buildNoise(@builtin(global_invocation_id) id: vec3u) {\r\n  let size = textureDimensions(outputNoise);\r\n  if any(id >= size) {\r\n    return;\r\n  }\r\n  let p = (vec3f(id) + .5) / vec3f(size) * 16.0;\r\n  let dx = noiseGradient(p);\r\n  let dy = noiseGradient(p + vec3f(7.1, 3.7, 11.3));\r\n  let dz = noiseGradient(p + vec3f(5.2, 7.9, 9.5));\r\n  textureStore(outputNoise, id, vec4f(dz.y - dy.z, dx.z - dz.x, dy.x - dx.y, 0));\r\n}\r\n";
//#endregion
//#region src/engine/CurlNoise.ts
async function nt(e) {
	let t = e.createShaderModule({
		label: "Periodic curl noise",
		code: tt
	}), n = (await t.getCompilationInfo()).messages.filter((e) => e.type === "error");
	if (n.length) throw Error(n.map((e) => `Noise WGSL ${e.lineNum}: ${e.message}`).join("\n"));
	let r = await e.createComputePipelineAsync({
		label: "Generate curl noise",
		layout: "auto",
		compute: {
			module: t,
			entryPoint: "buildNoise"
		}
	}), i = e.createTexture({
		label: "Periodic curl noise (2 MiB)",
		dimension: "3d",
		size: [
			64,
			64,
			64
		],
		format: "rgba16float",
		usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING
	});
	try {
		let t = e.createBindGroup({
			layout: r.getBindGroupLayout(0),
			entries: [{
				binding: 0,
				resource: i.createView()
			}]
		}), n = e.createCommandEncoder(), a = A(e, n, { label: "Generate curl noise" });
		return a.setPipeline(r), a.setBindGroup(0, t), a.dispatchWorkgroups(8, 16, 16), a.end(), e.queue.submit([n.finish()]), {
			texture: i,
			sampler: e.createSampler({
				minFilter: "linear",
				magFilter: "linear",
				addressModeU: "repeat",
				addressModeV: "repeat",
				addressModeW: "repeat"
			})
		};
	} catch (e) {
		throw i.destroy(), e;
	}
}
var rt = 60, it = 0, at = 1, ot = 2;
function st(e, t, n) {
	return (Math.imul(e, 73856093) ^ Math.imul(t, 19349663) ^ Math.imul(n, 83492791)) >>> 0;
}
var ct = class {
	tiles = /* @__PURE__ */ new Map();
	slots = [];
	dirty = !0;
	capacity = 0;
	created = [];
	snapshot = [];
	ground = !0;
	version = 0;
	get count() {
		return this.tiles.size;
	}
	get changed() {
		return this.dirty;
	}
	need(e, t, n) {
		for (let r = e[2]; r <= t[2]; r++) for (let i = this.ground ? Math.max(0, e[1]) : e[1]; i <= t[1]; i++) for (let a = e[0]; a <= t[0]; a++) {
			let e = `${a},${i},${r}`, t = this.tiles.get(e);
			if (t) {
				t.needed = n, t.closing && (t.closing = !1, this.dirty = !0);
				continue;
			}
			let o = this.slots.indexOf(void 0);
			o < 0 && (o = this.slots.length);
			let s = {
				coord: [
					a,
					i,
					r
				],
				slot: o,
				needed: n,
				closing: !1
			};
			this.slots[o] = s, this.tiles.set(e, s), this.created.push(o), this.dirty = !0;
		}
	}
	retire(e) {
		for (let [t, n] of this.tiles) n.closing ? (this.tiles.delete(t), this.slots[n.slot] = void 0, this.dirty = !0) : e - n.needed > rt && (n.closing = !0, this.dirty = !0);
		for (; this.slots.length && !this.slots[this.slots.length - 1];) this.slots.pop();
	}
	clear() {
		this.tiles.clear(), this.slots.length = 0, this.created = [], this.dirty = !0;
	}
	slotAt(e) {
		return this.tiles.get(`${e[0]},${e[1]},${e[2]}`)?.slot ?? -1;
	}
	get slotsUsed() {
		return this.slots.length;
	}
	takeCreated() {
		let e = this.created.filter((e) => this.slots[e]);
		return this.created = [], e;
	}
	get coordinates() {
		return this.snapshot;
	}
	tables(e) {
		if (e < this.slots.length) throw Error("Tile capacity is below the tiles in use.");
		this.capacity = e;
		let t = new Int32Array(e * 32).fill(-1), n = 256;
		for (; n < this.tiles.size * 2;) n *= 2;
		let r = new Int32Array(n * 4).fill(-1);
		for (let n = 0; n < e; n++) t.set([
			0,
			0,
			0,
			it
		], n * 32);
		for (let e of this.tiles.values()) {
			let [i, a, o] = e.coord, s = e.slot * 32;
			t.set([
				i,
				a,
				o,
				e.closing ? ot : at
			], s);
			let c = st(i, a, o) & n - 1;
			for (; r[c * 4 + 3] >= 0;) c = c + 1 & n - 1;
			r.set([
				i,
				a,
				o,
				e.slot
			], c * 4);
			for (let e = -1; e <= 1; e++) for (let n = -1; n <= 1; n++) for (let r = -1; r <= 1; r++) {
				let c = this.tiles.get(`${i + r},${a + n},${o + e}`);
				c && (t[s + 4 + (e + 1) * 9 + (n + 1) * 3 + r + 1] = c.slot);
			}
		}
		let { clusters: i, clusterOf: a } = this.clusters(), o = new Int32Array(e * 4);
		for (let t = 0; t < e; t++) {
			let e = this.slots[t];
			o.set(e ? [...e.coord, a.get(e)] : [
				0,
				0,
				0,
				-1
			], t * 4);
		}
		return this.snapshot = this.slots.map((e) => e && [...e.coord]), this.dirty = !1, this.version++, {
			records: t,
			hash: r,
			clusters: i,
			tiles: o
		};
	}
	clusters() {
		let e = /* @__PURE__ */ new Map(), t = [];
		for (let n of this.tiles.values()) {
			if (e.has(n)) continue;
			let r = t.length, i = {
				lo: [...n.coord],
				hi: [...n.coord]
			};
			e.set(n, r);
			let a = [n];
			for (; a.length;) {
				let [t, n, o] = a.pop().coord;
				for (let [e, r] of [
					t,
					n,
					o
				].entries()) i.lo[e] = Math.min(i.lo[e], r), i.hi[e] = Math.max(i.hi[e], r);
				for (let i = -1; i <= 1; i++) for (let s = -1; s <= 1; s++) for (let c = -1; c <= 1; c++) {
					let l = this.tiles.get(`${t + c},${n + s},${o + i}`);
					l && !e.has(l) && (e.set(l, r), a.push(l));
				}
			}
			t.push(i);
		}
		let n = t.map((e, t) => t), r = (e) => n[e] === e ? e : n[e] = r(n[e]);
		for (let e = !0; e;) {
			e = !1;
			for (let i = 0; i < t.length; i++) for (let a = i + 1; a < t.length; a++) {
				let o = r(i), s = r(a);
				o !== s && lt(t[o], t[s]) && (t[o] = {
					lo: t[o].lo.map((e, n) => Math.min(e, t[s].lo[n])),
					hi: t[o].hi.map((e, n) => Math.max(e, t[s].hi[n]))
				}, n[s] = o, e = !0);
			}
		}
		let i = [], a = /* @__PURE__ */ new Map();
		for (let e = 0; e < t.length; e++) r(e) === e && (a.set(e, i.length), i.push(t[e]));
		let o = /* @__PURE__ */ new Map();
		for (let [t, n] of e) o.set(t, a.get(r(n)));
		return {
			clusters: i,
			clusterOf: o
		};
	}
};
function lt(e, t) {
	return e.lo.every((n, r) => n <= t.hi[r] && t.lo[r] <= e.hi[r]);
}
//#endregion
//#region src/engine/fluidKernels.ts
var ut = [
	"advectVelocityWithBounds",
	"correctVelocity",
	"computeCurl",
	"applyForces",
	"computeDivergence",
	"project",
	"evolveFields",
	"advectScalars",
	"exportScalars"
], dt = ["applyForces", "evolveFields"], ft = ["applyForces", "evolveFields"], pt = [
	"advectVelocityWithBounds",
	"correctVelocity",
	"applyForces",
	"project",
	"evolveFields"
], N = [
	63,
	64,
	65,
	66
];
function mt() {
	let e = {
		advectVelocityWithBounds: [
			0,
			1,
			6,
			8,
			13,
			19,
			29
		],
		correctVelocity: [
			0,
			1,
			3,
			5,
			6,
			8,
			20,
			21
		],
		computeCurl: [
			0,
			1,
			6
		],
		applyForces: [
			0,
			1,
			2,
			3,
			6,
			8,
			11,
			12,
			30,
			31,
			73
		],
		computeDivergence: [
			0,
			1,
			7,
			8,
			15
		],
		project: [
			0,
			1,
			4,
			6
		],
		evolveFields: [
			0,
			1,
			2,
			3,
			5,
			6,
			8,
			16,
			22,
			23,
			36
		],
		advectScalars: [
			0,
			1,
			2,
			6,
			8,
			13
		],
		exportScalars: [
			0,
			4,
			6
		]
	};
	for (let t of pt) e[t].push(71);
	for (let t of ft) e[t].push(9, 70);
	for (let t of dt) e[t].push(26, 27);
	for (let t of ut) e[t].push(37, ...N);
	let t = [
		0,
		49,
		...N
	];
	Object.assign(e, {
		advectSmoke: [
			0,
			1,
			8,
			13,
			16,
			37,
			71,
			73,
			...N
		],
		evolveSmoke: [
			0,
			1,
			2,
			3,
			5,
			8,
			16,
			36,
			37,
			71,
			73,
			...N
		],
		zeroSmokeBricks: [
			0,
			16,
			49,
			74,
			75,
			...N
		],
		buildBricks: [
			0,
			9,
			26,
			36,
			39,
			45,
			57,
			63,
			64,
			70
		],
		freeBricks: [
			0,
			39,
			45,
			46,
			47,
			48,
			57
		],
		allocateBricks: [
			0,
			36,
			39,
			41,
			45,
			46,
			47,
			48,
			57,
			69
		],
		linkBricks: [
			0,
			63,
			64,
			65,
			67
		],
		buildSolids: [
			0,
			10,
			25,
			49,
			63,
			65,
			70,
			72
		],
		finishBricks: [
			0,
			41,
			43,
			47,
			48,
			57
		],
		zeroVelocityBricks: [
			...t,
			6,
			7,
			58,
			59,
			60,
			61
		],
		zeroFieldBricks: [
			...t,
			6,
			16,
			58,
			59
		],
		growFreeList: [
			46,
			47,
			51
		]
	});
	for (let t of Object.values(e)) t.sort((e, t) => e - t);
	return e;
}
var ht = mt(), gt = /* @__PURE__ */ new Set([
	"advectScalars",
	"evolveFields",
	"advectSmoke",
	"evolveSmoke"
]), _t = new Set(ut), vt = /* @__PURE__ */ new Set(["zeroVelocityBricks", "zeroFieldBricks"]), yt = /* @__PURE__ */ new Set([
	"advectVelocityWithBounds",
	"correctVelocity",
	"computeCurl",
	"applyForces",
	"computeDivergence",
	"project",
	"exportScalars"
]), bt = /* @__PURE__ */ new Set([
	"advectSmoke",
	"evolveSmoke",
	"zeroSmokeBricks"
]), xt = /* @__PURE__ */ new Set([
	0,
	22,
	51
]), St = /* @__PURE__ */ new Set([
	4,
	9,
	10,
	23,
	25,
	26,
	27,
	30,
	31,
	37,
	49,
	70,
	71
]), Ct = /* @__PURE__ */ new Set([
	7,
	36,
	39,
	41,
	43,
	45,
	46,
	47,
	48,
	57,
	60,
	61,
	72
]), wt = /* @__PURE__ */ new Set([8, 12]), Tt = {
	6: "rgba16float",
	13: "rgba32uint",
	16: "r16float",
	19: "rgba16float",
	29: "rgba16float",
	58: "rgba16float",
	59: "rgba16float",
	67: "rgba32sint",
	69: "r32sint",
	74: "r16float",
	75: "r16float"
}, Et = /* @__PURE__ */ new Set([
	...N,
	67,
	69
]), Dt = /* @__PURE__ */ new Set([5]);
function Ot(e) {
	let t = {
		binding: e,
		visibility: GPUShaderStage.COMPUTE
	};
	return xt.has(e) ? t.buffer = { type: "uniform" } : St.has(e) ? t.buffer = { type: "read-only-storage" } : Ct.has(e) ? t.buffer = { type: "storage" } : wt.has(e) ? t.sampler = { type: "filtering" } : e in Tt ? t.storageTexture = {
		access: "write-only",
		format: Tt[e],
		viewDimension: Et.has(e) ? "2d" : "3d"
	} : t.texture = Et.has(e) ? {
		viewDimension: "2d",
		sampleType: "sint"
	} : Dt.has(e) ? {
		viewDimension: "3d",
		sampleType: "uint"
	} : {
		viewDimension: "3d",
		sampleType: "float"
	}, t;
}
function kt(e) {
	return xt.has(e) || St.has(e) || Ct.has(e);
}
//#endregion
//#region src/engine/types.ts
var At = [
	1,
	2,
	4
], jt = [
	1,
	2,
	4
], Mt = [
	1,
	2,
	4
], P = 1 / 60, Nt = [
	8,
	16,
	32
], F = {
	maxTextureDimension3D: 2048,
	maxStorageBufferBindingSize: 134217728,
	maxBufferSize: 268435456
};
function Pt(e, t = F, n = 16) {
	let r = n ** 3, i = Math.max((n / e) ** 3 * 4, r / 8), a = Ft(n, t), o = e === 1 ? Math.min(a, Math.floor(t.maxTextureDimension3D / (n * 2))) : a;
	return Math.min(Math.floor(Math.min(t.maxStorageBufferBindingSize, t.maxBufferSize) / i), o * o * a) * r;
}
function Ft(e, t = F) {
	return Math.floor(t.maxTextureDimension3D / (e + 1));
}
function I(e, t = F, n = 16) {
	let r = Ft(n, t), i = Math.floor(Pt(e, t, n) / n ** 3), a = e === 1 ? Math.floor(t.maxTextureDimension3D / (n * 2)) : r;
	return Math.min(r, a, Math.max(4, Math.ceil(Math.sqrt(i / r))));
}
function L(e, t) {
	let n = Math.max(1, Math.ceil(e / t));
	return n <= t ? n : Math.ceil(n / t) * t;
}
function R(e, t, n) {
	return [
		t * n,
		Math.min(e, t) * n,
		Math.ceil(e / t) * n
	];
}
function It(e, t) {
	return Math.min(t, e * Math.ceil(128 / e));
}
function Lt(e, t, n = 8) {
	let r = (e) => Math.ceil(e / 2) * 4 * 3 + Math.ceil(e / 4) * 4;
	return Array.from({ length: Math.log2(n) }, (e, t) => (n / 2 ** t) ** 3).reduce((t, n) => t + r(e * n), 0) + [
		64,
		8,
		1
	].reduce((e, n) => e + r(t * n), 0);
}
function Rt(e) {
	let t = 256;
	for (; t < e * 2;) t *= 2;
	return e * 10630 + t * 16 + 164;
}
function zt(e, t = 1, n = F, r = !0, i = 16) {
	let a = I(t, n, i), o = L(e, a), s = (e) => R(o, a, e).reduce((e, t) => e * t, 1);
	return s(i + 1) * 26 + s(i / t + 1) * (t === 1 ? 24 : 40) + o * a * Math.max(i ** 3, 2 * (i / t) ** 3) * 4 * (r ? 4 : 1) + Math.min(o * a, e) * (4 + i ** 3 / 8) + 16;
}
function Bt(e, t, n, r = 16) {
	if (n === 1) return 192;
	let i = I(t, F, r);
	return R(L(e, i), i, r / n + 1).reduce((e, t) => e * t, 6) + 192;
}
function Vt(e, t = 1, n = 16, r = 1, i = !0, a = 16) {
	return zt(e, t, F, i, a) + Bt(e, t, r, a) + Lt(e, n, a / t) + Rt(n) + 64 ** 3 * 8 + 640;
}
function Ht(e, t = 16, n = 0, r = 4) {
	let i = t;
	return e * ((i / r + 1) ** 3 * 8 + (i / 8) ** 3 * 4) + Math.max(1, Math.ceil(n / 4096)) * 4096 * 4 + 8192 + 4096 + 80;
}
//#endregion
//#region src/engine/FluidSimulation.ts
var Ut = 1, z = {
	velocity: 0,
	velocityTall: 12,
	field: 24,
	zeroedVelocity: 36,
	zeroedField: 48,
	brick: 60,
	zeroedBrick: 72,
	brickOctet: 84,
	smokeRender: 144
}, Wt = 65535, Gt = 16, B = 16, Kt = [
	"emitters",
	"colliders",
	"occupancy",
	"meshTables",
	"meshSources",
	"forces",
	"coverage",
	"tileLists"
], qt = {
	emitters: 9,
	colliders: 10,
	occupancy: 25,
	meshTables: 26,
	meshSources: 27,
	forces: 30,
	coverage: 31,
	tileLists: 70
}, Jt = {
	emitters: 80,
	colliders: 112,
	occupancy: 4,
	meshTables: 4,
	meshSources: 48,
	forces: 16,
	coverage: 4,
	tileLists: 4
}, Yt = [
	[
		1,
		0,
		0
	],
	[
		0,
		1,
		0
	],
	[
		0,
		0,
		1
	]
], Xt = 28, Zt = 8;
function Qt(e, t) {
	return e ? {
		lo: e.lo.map((e, n) => Math.min(e, t.lo[n])),
		hi: e.hi.map((e, n) => Math.max(e, t.hi[n]))
	} : t;
}
var $t = 2, en = 28, tn = class e {
	device;
	voxelSize;
	velocityDivisor;
	smokeDivisor;
	scalarMacCormack;
	smokeBrickCells;
	smokePools = [];
	get smoke() {
		return this.smokePools[0] ?? this.field;
	}
	get renderScratch() {
		return this.predictorApronDirty = !0, this.fieldForward;
	}
	get renderSmokeScratch() {
		return this.smokePools.length ? (this.smokePredictorApronDirty = !0, this.smokePools[1]) : this.renderScratch;
	}
	brickCells;
	brickShift;
	velocityBrickCells;
	velocityBrickShift;
	poolSide;
	voxelBudget = Infinity;
	poolSlots = 0;
	usedSlots = 0;
	sourceIds = /* @__PURE__ */ new Set();
	poolLimited = !1;
	cutoff = 0;
	activeBrickCount = 0;
	time = 0;
	steps = 0;
	field;
	velocity;
	expansionRate;
	velocityBack;
	fieldForward;
	predictorApronDirty = !1;
	smokePredictorApronDirty = !1;
	fieldCorrected;
	get velocityScratch() {
		return [this.fieldForward, this.fieldCorrected];
	}
	donors;
	curl;
	poolRows = 0;
	maxSlots;
	freeSlots;
	pressure;
	divergence;
	poolState;
	poolTarget = 0;
	poolGrownAt = 0;
	directory = new ct();
	tiles;
	tileTable;
	clusters = [];
	clusterTiles = /* @__PURE__ */ new Int32Array();
	contentTiles = [];
	contentStep = -1;
	renderBoxes = [];
	renderClusters = [];
	renderTiles = /* @__PURE__ */ new Int32Array();
	renderVersion = 0;
	renderStale = !0;
	dispatchArgs;
	latestPressure;
	activityReads = [];
	activityBuffers = /* @__PURE__ */ new Set();
	epoch = 0;
	pipelines = /* @__PURE__ */ new Map();
	pressureSolver;
	bindings = /* @__PURE__ */ new Map();
	ids = /* @__PURE__ */ new WeakMap();
	nextId = 0;
	forceFields;
	fieldUniform;
	smokeUniform;
	velocityUniform;
	growthUniform;
	flameUniform;
	flameRamps;
	scene = /* @__PURE__ */ new Map();
	solids;
	solidsStale = !0;
	occupancy = [];
	occupancyOffsets = [];
	meshRecords;
	meshVersion = -1;
	meshCount = 0;
	meshBounds = /* @__PURE__ */ new WeakMap();
	uploads;
	meshRasterizer;
	sampler;
	noise;
	uniformData = /* @__PURE__ */ new Float32Array(48);
	mayHaveFlame = !1;
	ground = !0;
	colliderCount = 0;
	constructor(e, t) {
		if (this.device = e, this.uploads = new ve(e.queue), !Number.isFinite(t.voxelSize) || t.voxelSize < 1e-4 || t.voxelSize > 16) throw Error("voxelSize must be from 0.0001 to 16 meters.");
		if (this.voxelSize = t.voxelSize, this.velocityDivisor = t.velocityDivisor ?? 1, !jt.includes(this.velocityDivisor)) throw Error("velocityDivisor must be 1, 2 or 4.");
		if (this.brickCells = t.brickSize ?? 16, !Nt.includes(this.brickCells)) throw Error("brickSize must be 8, 16 or 32 fine cells.");
		if (this.brickShift = Math.log2(this.brickCells), this.velocityBrickCells = this.brickCells / this.velocityDivisor, this.velocityBrickShift = Math.log2(this.velocityBrickCells), this.smokeDivisor = t.smokeDivisor ?? 1, this.scalarMacCormack = t.scalarMacCormack ?? !0, typeof this.scalarMacCormack != "boolean") throw Error("scalarMacCormack must be a boolean.");
		if (!Mt.includes(this.smokeDivisor)) throw Error("smokeDivisor must be 1, 2 or 4.");
		this.smokeBrickCells = this.brickCells / this.smokeDivisor, this.poolSide = I(this.velocityDivisor, e.limits, this.brickCells), this.maxSlots = this.poolSide ** 2 * Ft(this.brickCells, e.limits);
		let n = [
			t.voxelSize,
			t.voxelSize,
			t.voxelSize
		];
		this.meshRasterizer = new pe(n), this.forceFields = new _e(n.map((e) => e * this.velocityDivisor), this.velocityBrickCells);
		let r = (t, n, r) => e.createBuffer({
			label: t,
			size: n,
			usage: r | GPUBufferUsage.COPY_DST
		});
		this.fieldUniform = r("Field grid parameters", 192, GPUBufferUsage.UNIFORM), this.smokeUniform = r("Smoke grid parameters", 192, GPUBufferUsage.UNIFORM), this.velocityUniform = r("Velocity grid parameters", 192, GPUBufferUsage.UNIFORM), this.growthUniform = r("Pool growth", 16, GPUBufferUsage.UNIFORM), this.flameUniform = r("Flame evolution parameters", 48, GPUBufferUsage.UNIFORM), this.flameRamps = r("Flame response ramps", xe.length * 8 * 8, GPUBufferUsage.STORAGE);
		for (let e of Kt) this.upload(e, /* @__PURE__ */ new Uint32Array(4));
		this.dispatchArgs = r("Brick dispatch sizes", 156, GPUBufferUsage.STORAGE | GPUBufferUsage.INDIRECT), this.sampler = e.createSampler({
			label: "Trilinear advection",
			minFilter: "linear",
			magFilter: "linear",
			addressModeU: "clamp-to-edge",
			addressModeV: "clamp-to-edge",
			addressModeW: "clamp-to-edge"
		}), this.allocate();
	}
	static async create(t, n) {
		for (let e of ["texture-formats-tier1"]) if (!t.features.has(e)) throw Error(`Fire Pro requires the WebGPU device feature "${e}" for 16-bit simulation storage.`);
		let r = new e(t, n);
		try {
			let e = t.createShaderModule({
				label: "Three.js Fire Pro fluid solver",
				code: Ke(t, r.scalarMacCormack ? qe : Je)
			}), n = (await e.getCompilationInfo()).messages.filter((e) => e.type === "error");
			if (n.length) throw Error(n.map((e) => `Fluid WGSL ${e.lineNum}: ${e.message}`).join("\n"));
			return await Promise.all(Object.entries(ht).map(async ([n, i]) => {
				let a = t.createPipelineLayout({ bindGroupLayouts: [t.createBindGroupLayout({ entries: i.map((e) => {
					let t = Ot(e);
					return e === 13 && !r.scalarMacCormack && (t.storageTexture.format = "r32uint"), t;
				}) })] });
				r.pipelines.set(n, await t.createComputePipelineAsync({
					label: n,
					layout: a,
					compute: {
						module: e,
						entryPoint: n,
						...gt.has(n) ? { constants: { SCALAR_MACCORMACK: Number(r.scalarMacCormack) } } : {}
					}
				}));
			})), r.pressureSolver = await et.create(t, r.velocityUniform, r.velocityBrickCells), r.pressureSolver.setBricks(r.pressureBricks()), r.noise = await nt(t), r;
		} catch (e) {
			throw r.dispose(), e;
		}
	}
	get velocitySpacing() {
		return this.voxelSize * this.velocityDivisor;
	}
	get tileSize() {
		return 4 * this.brickCells * this.voxelSize;
	}
	sourceBricks(e, t) {
		let n = this.brickCells * this.voxelSize;
		return e.size.reduce((r, i, a) => {
			let o = Math.abs(e.velocity[a]) + Math.abs(e.outwardSpeed), s = Math.min(n, 2 * this.velocitySpacing + o * t);
			return r * (Math.ceil(2 * (Math.max(i, .03) + s) / n) + 1);
		}, 1);
	}
	allocate() {
		this.predictorApronDirty = !1, this.smokePredictorApronDirty = !1;
		let e = It(this.poolSide, this.slotLimit());
		this.poolRows = L(e, this.poolSide), this.poolSlots = e, this.usedSlots = 0, this.poolTarget = 0, this.sourceIds.clear(), this.poolLimited = !1, this.velocity = this.poolTexture("Velocity A", "velocity"), this.velocityBack = this.poolTexture("Velocity B", "velocity"), this.curl = this.poolTexture("Curl", "velocity"), this.field = this.poolTexture("Smoke output heat lifetime fuel", "field"), this.smokePools = this.smokeDivisor === 1 ? [] : [
			"Smoke A",
			"Smoke predictor",
			"Smoke B"
		].map((e) => this.poolTexture(e, "smoke", "r16float")), this.fieldForward = this.poolTexture("Advected fields", "field"), this.fieldCorrected = this.poolTexture("Corrected fields", "field"), this.expansionRate = this.poolTexture("Flame target divergence", "field", "r16float"), this.createDonors(), this.freeSlots = this.device.createBuffer({
			label: "Free slots",
			size: e * 4,
			usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST
		}), this.device.queue.writeBuffer(this.freeSlots, 0, Uint32Array.from({ length: e }, (t, n) => e - 1 - n)), this.poolState = this.device.createBuffer({
			label: "Free slot count and failed allocations",
			size: 16,
			usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST
		}), this.device.queue.writeBuffer(this.poolState, 0, new Int32Array([
			e,
			0,
			0,
			0
		])), this.pressure = [this.slotScalars("Pressure A", e), this.slotScalars("Pressure B", e)], this.divergence = this.slotScalars("Divergence", e), this.latestPressure = this.pressure[0], this.solids = this.slotSolids(e), this.solidsStale = !0, this.directory.clear(), this.contentTiles = [], this.contentStep = -1, this.tiles = this.createTiles(Gt), this.applyTiles(), this.updateBoxes([]), this.bindings.clear();
	}
	poolTexture(e, t, n = "rgba16float", r = this.poolRows) {
		let i = (t === "field" ? this.brickCells : t === "smoke" ? this.smokeBrickCells : this.velocityBrickCells) + 1;
		return this.device.createTexture({
			label: `${e} pool`,
			size: R(r, this.poolSide, i),
			dimension: "3d",
			format: n,
			usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST
		});
	}
	createDonors(e = this.poolRows) {
		let t = R(e, this.poolSide, this.brickCells);
		this.velocityDivisor === 1 && (t[0] *= 2), this.donors = this.device.createTexture({
			label: this.scalarMacCormack ? "Shared compact donor bounds" : "Velocity trace donors",
			size: t,
			dimension: "3d",
			format: this.scalarMacCormack ? "rgba32uint" : "r32uint",
			usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING
		});
	}
	slotScalars(e, t) {
		return this.device.createBuffer({
			label: e,
			size: t * this.velocityBrickCells ** 3 * Ge(this.device),
			usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST
		});
	}
	slotSolids(e) {
		return this.device.createBuffer({
			label: "Solid cells",
			size: e * this.brickCells ** 3 / 8,
			usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST
		});
	}
	upload(e, t) {
		let n = Math.max(16, Jt[e], Math.ceil(t.byteLength / 4) * 4), r = this.scene.get(e);
		if (!r || r.size < n) {
			if (n > this.device.limits.maxStorageBufferBindingSize) throw Error(`The scene's ${e} exceed the GPU storage-buffer limit.`);
			r?.destroy(), r = this.device.createBuffer({
				label: `Scene ${e}`,
				size: Math.min(this.device.limits.maxStorageBufferBindingSize, Math.ceil(n * 1.5 / 16) * 16),
				usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
			}), this.scene.set(e, r), this.bindings.clear();
		}
		return this.uploads.write(r, t);
	}
	directoryTexture(e, t, n) {
		return this.device.createTexture({
			label: e,
			size: n,
			format: t,
			usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST
		});
	}
	clearEntries(e, t, n) {
		n <= t || this.device.queue.writeTexture({
			texture: e,
			origin: [0, t]
		}, new Int32Array((n - t) * 64).fill(-1), { bytesPerRow: 256 }, [64, n - t]);
	}
	createTiles(e) {
		let t = this.device.limits.maxTextureDimension2D;
		if (e > t) throw Error(`The simulation needs more than ${t} tiles.`);
		let n = e * 64, r = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC, i = (e, t) => this.device.createBuffer({
			label: e,
			size: t,
			usage: r
		}), a = i("Brick pages", n * 4);
		this.device.queue.writeBuffer(a, 0, new Int32Array(n).fill(-1));
		let o = this.directoryTexture("Brick entries", "r32sint", [64, e]);
		return this.clearEntries(o, 0, e), {
			capacity: e,
			records: this.directoryTexture("Tile records", "rgba32sint", [8, e]),
			entries: o,
			brickRecords: this.directoryTexture("Brick records", "rgba32sint", [64 * en / 4, e]),
			pages: a,
			activity: i("Brick and tile content", (n + e) * 4),
			brickState: i("Brick state", n * 4),
			activeBricks: i("Active bricks", (n + 1) * 4),
			zeroBricks: i("Zeroed bricks", (4 * n + 1) * 4),
			blockRanks: i("Slot ranks per block of bricks", Math.ceil(n / 256) * 8)
		};
	}
	destroyTiles(e) {
		for (let [t, n] of Object.entries(e)) t !== "capacity" && n.destroy();
	}
	applyTiles() {
		let e = this.directory, t = Math.max(Gt, e.slotsUsed);
		if (t > this.tiles.capacity) {
			let e = this.tiles.capacity;
			for (; e < t;) e *= 2;
			let n = this.tiles, r = this.createTiles(e), i = this.device.createCommandEncoder({ label: "Grow tiles" }), a = n.capacity * 64 * 4;
			for (let e of [
				"pages",
				"brickState",
				"activity"
			]) i.copyBufferToBuffer(n[e], 0, r[e], 0, a);
			for (let e of ["entries", "brickRecords"]) i.copyTextureToTexture({ texture: n[e] }, { texture: r[e] }, [n[e].width, n.capacity]);
			this.device.queue.submit([i.finish()]), this.destroyTiles(n), this.tiles = r;
		}
		let n = e.tables(this.tiles.capacity);
		this.clusters = n.clusters, this.clusterTiles = n.tiles, this.renderStale = !0;
		let r = this.device.queue;
		r.writeTexture({ texture: this.tiles.records }, n.records, { bytesPerRow: 128 }, [8, this.tiles.capacity]);
		let i = n.hash.length / 4 / 256;
		this.tileTable?.height !== i && (this.tileTable?.destroy(), this.tileTable = this.directoryTexture("Tile hash", "rgba32sint", [256, i])), r.writeTexture({ texture: this.tileTable }, n.hash, { bytesPerRow: 4096 }, [256, i]);
		let a = (/* @__PURE__ */ new Int32Array(64)).fill(-1), o = /* @__PURE__ */ new Uint32Array(64);
		for (let t of e.takeCreated()) {
			let e = t * 64 * 4;
			r.writeBuffer(this.tiles.pages, e, a), r.writeBuffer(this.tiles.brickState, e, o), r.writeBuffer(this.tiles.activity, e, o), this.clearEntries(this.tiles.entries, t, t + 1);
		}
		this.bindings.clear(), this.pressureSolver?.setBricks(this.pressureBricks());
	}
	pressureBricks() {
		return {
			list: this.tiles.activeBricks,
			zeroed: this.tiles.zeroBricks,
			dispatch: this.dispatchArgs,
			offsets: {
				tiles: z.velocity,
				octets: z.brickOctet,
				zeroed: z.zeroedBrick,
				coarse: [
					96,
					108,
					120,
					132
				]
			},
			solids: this.solids,
			directory: {
				tiles: this.tiles.records,
				table: this.tileTable,
				entries: this.tiles.entries,
				bricks: this.tiles.brickRecords
			},
			tiles: this.tiles.capacity,
			slots: this.poolSlots
		};
	}
	slotLimit() {
		let e = Math.min(this.voxelBudget, Pt(this.velocityDivisor, this.device.limits, this.brickCells));
		return Math.max(1, Math.min(this.maxSlots, Math.floor(e / this.brickCells ** 3)));
	}
	reset() {
		this.epoch++, this.releaseActivityReads(), this.releasePools(), this.destroyTiles(this.tiles), this.allocate(), this.time = 0, this.steps = 0, this.mayHaveFlame = !1, this.poolGrownAt = 0, this.activeBrickCount = 0;
	}
	get renderBricks() {
		return {
			version: this.renderVersion,
			boxes: this.renderBoxes,
			tiles: this.renderTiles,
			pages: this.tiles.pages,
			active: this.tiles.activeBricks,
			zeroed: this.tiles.zeroBricks,
			dispatch: this.dispatchArgs,
			activeOffset: z.brick,
			zeroedOffset: z.zeroedBrick,
			fieldOffset: z.field,
			smokeOffset: z.smokeRender
		};
	}
	get memoryBytes() {
		let e = (e, t) => e.width * e.height * e.depthOrArrayLayers * t, t = /* @__PURE__ */ new Set([
			this.velocity,
			this.velocityBack,
			this.curl,
			this.field,
			this.fieldForward,
			this.fieldCorrected
		]), n = e(this.expansionRate, 2) + e(this.donors, this.scalarMacCormack ? 16 : 4);
		for (let r of t) n += e(r, 8);
		for (let t of this.smokePools) n += e(t, 2);
		for (let e of [
			...this.pressure,
			this.divergence,
			this.solids,
			this.freeSlots,
			this.poolState,
			this.fieldUniform,
			this.smokeUniform,
			this.velocityUniform,
			this.growthUniform,
			this.flameUniform,
			this.flameRamps,
			this.dispatchArgs,
			this.tiles.pages,
			this.tiles.brickState,
			this.tiles.activity,
			this.tiles.activeBricks,
			this.tiles.zeroBricks,
			this.tiles.blockRanks,
			...this.activityBuffers
		]) n += e.size;
		n += e(this.tiles.records, 16) + e(this.tiles.entries, 4) + e(this.tiles.brickRecords, 16) + e(this.tileTable, 16);
		for (let e of [
			"emitters",
			"colliders",
			"occupancy",
			"tileLists"
		]) n += this.scene.get(e).size;
		return n += this.pressureSolver?.memoryBytes ?? 0, this.noise && (n += e(this.noise.texture, 8)), n;
	}
	get forceMemoryBytes() {
		return this.scene.get("forces").size + this.scene.get("coverage").size;
	}
	get meshMemoryBytes() {
		return this.scene.get("meshSources").size + this.scene.get("meshTables").size;
	}
	needBox(e, t, n) {
		let r = this.tileSize;
		this.directory.need(e.map((e) => Math.floor((e - n) / r)), t.map((e) => Math.floor((e + n) / r)), this.steps);
	}
	bricksOver(e, t) {
		let n = this.brickCells * this.voxelSize;
		return {
			lo: e.map((e) => Math.floor(e / n)),
			hi: t.map((e) => Math.floor(e / n))
		};
	}
	updateTiles(e) {
		this.directory.retire(this.steps);
		let t = 2 * this.brickCells * this.voxelSize + this.tileSize, n = [];
		for (let r of e) {
			if (r.samples?.length) {
				let e = this.meshBounds.get(r.samples);
				if (!e) {
					let t = [
						Infinity,
						Infinity,
						Infinity
					], n = [
						-Infinity,
						-Infinity,
						-Infinity
					];
					for (let { position: e } of r.samples) for (let r = 0; r < 3; r++) t[r] = Math.min(t[r], e[r]), n[r] = Math.max(n[r], e[r]);
					e = {
						lo: t,
						hi: n
					}, this.meshBounds.set(r.samples, e);
				}
				this.needBox(e.lo, e.hi, t + this.voxelSize), n.push(this.bricksOver(e.lo, e.hi));
				continue;
			}
			let e = Math.max(...r.size, .03) + r.outwardSpeed * .25, i = r.position.map((t) => t - e), a = r.position.map((t) => t + e);
			this.needBox(i, a, t), n.push(this.bricksOver(i, a));
		}
		for (let { tile: e } of this.contentTiles) this.directory.need(e.map((e) => e - 1), e.map((e) => e + 1), this.steps);
		this.directory.changed && this.applyTiles(), this.updateBoxes(n);
	}
	updateBoxes(e) {
		let t = /* @__PURE__ */ new Map(), n = (e) => {
			let n = e.lo.map((t, n) => Math.floor((t + e.hi[n]) / 2));
			this.ground && (n[1] = Math.max(0, n[1]));
			let r = this.directory.slotAt(n.map((e) => Math.floor(e / 4)));
			if (r < 0) return;
			let i = this.clusterTiles[r * 4 + 3];
			t.set(i, Qt(t.get(i), e));
		};
		for (let { tile: e, bricks: t } of this.contentTiles) {
			let r = [
				0,
				1,
				2
			].map((e) => t >> e * 4 & 15);
			n({
				lo: e.map((e, t) => e * 4 + Math.log2(r[t] & -r[t])),
				hi: e.map((e, t) => e * 4 + Math.floor(Math.log2(r[t])))
			});
		}
		for (let t of e) n(t);
		let r = [...t.keys()].sort((e, t) => e - t), i = r.map((e) => {
			let n = t.get(e), r = this.clusters[e];
			return {
				lo: n.lo.map((e, t) => Math.max(e - $t, r.lo[t] * 4)),
				hi: n.hi.map((e, t) => Math.min(e + $t, (r.hi[t] + 1) * 4 - 1))
			};
		});
		if (!(r.length === this.renderClusters.length && r.every((e, t) => e === this.renderClusters[t]) && i.every((e, t) => [
			0,
			1,
			2
		].every((n) => e.lo[n] === this.renderBoxes[t].lo[n] && e.hi[n] === this.renderBoxes[t].hi[n])) && !this.renderStale)) {
			this.renderStale = !1, this.renderBoxes = i, this.renderClusters = r, this.renderTiles = this.clusterTiles.slice();
			for (let e = 3; e < this.renderTiles.length; e += 4) this.renderTiles[e] >= 0 && (this.renderTiles[e] = r.indexOf(this.renderTiles[e]));
			this.renderVersion++;
		}
	}
	encodeAllocation(e, t) {
		for (let t of [
			"buildBricks",
			"freeBricks",
			"allocateBricks",
			"linkBricks",
			"finishBricks"
		]) this.encode(e, t);
		(t || this.solidsStale) && this.encode(e, "buildSolids");
	}
	encodeZeroing(e) {
		let [t, n] = this.pressure;
		this.encode(e, "zeroVelocityBricks", {
			6: this.velocity,
			58: this.velocityBack,
			59: this.curl,
			7: t,
			60: n,
			61: this.divergence
		}, { grid: "velocity" }), this.encode(e, "zeroFieldBricks", {
			6: this.field,
			58: this.fieldForward,
			59: this.fieldCorrected,
			16: this.expansionRate
		}, { grid: "field" }), this.smokeDivisor > 1 && this.encode(e, "zeroSmokeBricks", {
			16: this.smokePools[0],
			74: this.smokePools[1],
			75: this.smokePools[2]
		});
	}
	growPool(e) {
		let t = this.slotLimit(), n = L(Math.min(e, t), this.poolSide), r = Math.min(t, n * this.poolSide);
		if (r <= this.poolSlots) return;
		let i = this.device.createCommandEncoder({ label: "Grow brick pools" }), a = [], o = (e, t, r = !1) => {
			let o = this.poolTexture(e.label.replace(/ pool$/, ""), t, e.format, n);
			return r && i.copyTextureToTexture({ texture: e }, { texture: o }, [
				e.width,
				e.height,
				e.depthOrArrayLayers
			]), a.push(e), o;
		};
		this.velocity = o(this.velocity, "velocity", !0), this.velocityBack = o(this.velocityBack, "velocity"), this.curl = o(this.curl, "velocity"), this.field = o(this.field, "field", !0), this.fieldForward = o(this.fieldForward, "field"), this.fieldCorrected = o(this.fieldCorrected, "field"), this.expansionRate = o(this.expansionRate, "field", !0), this.smokePools = this.smokePools.map((e, t) => o(e, "smoke", t === 0)), a.push(this.donors), this.createDonors(n);
		let s = [this.slotScalars("Pressure A", r), this.slotScalars("Pressure B", r)], c = this.pressure.indexOf(this.latestPressure);
		i.copyBufferToBuffer(this.latestPressure, 0, s[c], 0, this.latestPressure.size), a.push(...this.pressure, this.divergence), this.pressure = s, this.latestPressure = s[c], this.divergence = this.slotScalars("Divergence", r);
		let l = this.slotSolids(r);
		i.copyBufferToBuffer(this.solids, 0, l, 0, this.solids.size), a.push(this.solids), this.solids = l;
		let u = r - this.poolSlots, d = this.device.createBuffer({
			label: "Free slots",
			size: r * 4,
			usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST
		});
		i.copyBufferToBuffer(this.freeSlots, 0, d, u * 4, this.poolSlots * 4), a.push(this.freeSlots), this.freeSlots = d, this.device.queue.writeBuffer(this.growthUniform, 0, new Uint32Array([
			this.poolSlots,
			u,
			0,
			0
		])), this.bindings.clear();
		let f = A(this.device, i, { label: "Grow free list" });
		this.encode(f, "growFreeList", {}, { workgroups: [
			Math.ceil(u / 64),
			1,
			1
		] }), f.end(), this.device.queue.submit([i.finish()]);
		for (let e of a) e.destroy();
		this.predictorApronDirty = !1, this.smokePredictorApronDirty = !1, this.poolRows = n, this.poolSlots = r, this.poolGrownAt = this.steps, this.pressureSolver?.setBricks(this.pressureBricks());
	}
	releasePools() {
		for (let e of [
			...this.pressure,
			this.divergence,
			this.solids
		]) e.destroy();
		for (let e of /* @__PURE__ */ new Set([
			this.velocity,
			this.velocityBack,
			this.curl,
			this.field,
			this.fieldForward,
			this.fieldCorrected,
			this.expansionRate,
			this.donors,
			...this.smokePools
		])) e.destroy();
		this.freeSlots.destroy(), this.poolState.destroy(), this.bindings.clear();
	}
	writeUniforms() {
		let e = this.uniformData;
		e[14] = this.smokeDivisor, e[15] = Math.log2(this.smokeBrickCells);
		let t = this.velocitySpacing;
		e.set([
			t,
			t,
			t,
			this.velocityBrickShift
		], 20), e.set([
			this.voxelSize,
			this.voxelSize,
			this.voxelSize
		], 24);
		let n = Math.max(0, this.poolSlots - this.slotLimit());
		e.set([
			this.poolSide,
			this.poolSide,
			n,
			this.brickShift
		], 28), e.set([
			this.tiles.capacity * 64,
			0,
			0,
			0
		], 32), e.set([
			this.voxelSize,
			this.voxelSize,
			this.voxelSize
		], 0), e[39] = Number(this.predictorApronDirty), this.device.queue.writeBuffer(this.fieldUniform, 0, e), e.set([
			t,
			t,
			t
		], 0), this.device.queue.writeBuffer(this.velocityUniform, 0, e), e.set([
			1,
			1,
			1
		].map(() => this.voxelSize * this.smokeDivisor), 0), e[39] = Number(this.smokePredictorApronDirty), this.device.queue.writeBuffer(this.smokeUniform, 0, e), e[39] = Number(this.predictorApronDirty);
	}
	brickId(e) {
		let t = this.directory.slotAt(e.map((e) => Math.floor(e / 4)));
		if (t < 0) return -1;
		let [n, r, i] = e.map((e) => e & 3);
		return t * 64 + (i * 4 + r) * 4 + n;
	}
	packScene(e) {
		let t = this.tileSize, n = this.brickCells * this.voxelSize, r = this.tiles.capacity, i = this.directory.coordinates, a = [
			0,
			1,
			2
		].map(() => Array.from({ length: r }, () => [])), o = (e, n, r) => {
			let o = r?.lo.map((e) => Math.floor(e / t)), s = r?.hi.map((e) => Math.floor(e / t));
			if ((o && s ? s.reduce((e, t, n) => e * Math.max(0, t - o[n] + 1), 1) : Infinity) > this.directory.count) {
				i.forEach((t, r) => {
					t && (!o || t.every((e, t) => e >= o[t] && e <= s[t])) && a[e][r].push(n);
				});
				return;
			}
			for (let t = o[2]; t <= s[2]; t++) for (let r = o[1]; r <= s[1]; r++) for (let i = o[0]; i <= s[0]; i++) {
				let o = this.directory.slotAt([
					i,
					r,
					t
				]);
				o >= 0 && a[e][o].push(n);
			}
		}, s = (e, t, n) => ({
			lo: e.map((e) => e - n),
			hi: t.map((e) => e + n)
		}), c = e.sources.filter((e) => e.shape !== "mesh"), l = new Float32Array(Math.max(1, c.length) * 20);
		c.forEach((e, t) => {
			l.set([
				...e.position,
				1,
				...e.size,
				Number(e.shape === "box"),
				e.flame,
				e.heatRate,
				e.smokeRate,
				e.velocityResponse,
				...e.velocity,
				e.outwardSpeed,
				e.variation?.period ?? .5,
				e.variation?.strength ?? 0,
				e.fuelRate ?? 0,
				0
			], t * 20);
			let r = e.size.map((e) => Math.max(e, .03));
			o(0, t, s(e.position.map((e, t) => e - r[t]), e.position.map((e, t) => e + r[t]), 2 * n));
		}), this.upload("emitters", l);
		let u = e.colliders.flatMap((e) => e.shape === "mesh" ? [e.occupancy] : []), d = !1;
		if (u.length !== this.occupancy.length || u.some((e, t) => e !== this.occupancy[t])) {
			this.occupancyOffsets = [];
			let e = 0;
			for (let t of u) {
				if (t.mask.length !== t.size.reduce((e, t) => e * t, 1)) throw Error("Mesh collider occupancy does not match its size.");
				this.occupancyOffsets.push(e), e += Math.ceil(t.mask.length / 32);
			}
			let t = new Uint32Array(Math.max(1, e));
			u.forEach(({ mask: e }, n) => {
				let r = this.occupancyOffsets[n];
				for (let n = 0; n < e.length; n++) e[n] !== 0 && (t[r + (n >>> 5)] |= 1 << (n & 31));
			}), this.upload("occupancy", t), this.occupancy = u, d = !0;
		}
		let f = /* @__PURE__ */ new ArrayBuffer(Math.max(1, e.colliders.length) * Xt * 4), p = new Float32Array(f), m = new Int32Array(f), h = 0;
		e.colliders.forEach((e, t) => {
			let n = t * Xt;
			if (e.shape === "mesh") {
				let { lo: r, size: i } = e.occupancy;
				p.set([
					0,
					0,
					0,
					2,
					1,
					1,
					1,
					0,
					1,
					0,
					0,
					0,
					0,
					1,
					0,
					0,
					0,
					0,
					1,
					0
				], n), m.set([
					...r,
					this.occupancyOffsets[h++],
					...i,
					0
				], n + 20), o(2, t, {
					lo: r.map((e) => e * this.voxelSize),
					hi: r.map((e, t) => (e + i[t]) * this.voxelSize)
				});
				return;
			}
			let [r, i, a] = e.axes ?? Yt;
			p.set([
				...e.position,
				+(e.shape === "box"),
				...e.size,
				0,
				...r,
				0,
				...i,
				0,
				...a,
				0
			], n);
			let s = e.shape === "box" ? [
				0,
				1,
				2
			].map((t) => Math.abs(r[t]) * e.size[0] + Math.abs(i[t]) * e.size[1] + Math.abs(a[t]) * e.size[2]) : e.size;
			o(2, t, {
				lo: e.position.map((e, t) => e - s[t]),
				hi: e.position.map((e, t) => e + s[t])
			});
		}), (this.upload("colliders", new Uint8Array(f)) || e.colliders.length !== this.colliderCount) && (d = !0), this.colliderCount = e.colliders.length, d && (this.solidsStale = !0, this.pressureSolver.invalidateGeometry());
		let g = r * 64, _ = this.forceFields.prepare(e.forces ?? [], g, this.directory.version, (e) => this.brickId(e));
		this.upload("forces", _.data), this.upload("coverage", _.coverage), _.reach.forEach((e, t) => o(1, t, e && s(e.lo, e.hi, n)));
		let v = this.meshRasterizer.prepare(e.sources);
		if (v.records !== this.meshRecords && this.upload("meshSources", new Uint8Array(v.records)), v.records !== this.meshRecords || this.directory.version !== this.meshVersion || g !== this.meshCount) {
			this.meshRecords = v.records, this.meshVersion = this.directory.version, this.meshCount = g;
			let e = new Int32Array(v.records), t = this.brickShift, n = this.brickCells - 1, r = /* @__PURE__ */ new Map(), i = [];
			for (let a = 1; a <= v.count; a++) {
				let o = [
					0,
					1,
					2
				].map((t) => e[a * 12 + t]), s = this.brickId(o.map((e) => e >> t));
				if (s < 0) continue;
				let c = r.get(s);
				c === void 0 && r.set(s, c = r.size), i.push([((c << t | o[2] & n) << t | o[1] & n) << t | o[0] & n, a]);
			}
			let a = new Int32Array(g + r.size * this.brickCells ** 3);
			a.fill(-1, 0, g);
			for (let [e, t] of r) a[e] = t;
			for (let [e, t] of i) a[g + e] = t;
			this.upload("meshTables", a);
		}
		let y = r * Zt;
		for (let e of a) for (let t of e) y += t.length;
		let b = new Uint32Array(y), x = r * Zt;
		for (let e = 0; e < r; e++) a.forEach((t, n) => {
			b.set([x, t[e].length], e * Zt + 2 * n), b.set(t[e], x), x += t[e].length;
		});
		return this.upload("tileLists", b), {
			colliders: e.colliders.length,
			meshRecords: v.count
		};
	}
	step(e, t = P) {
		if (!Number.isFinite(t) || t <= 0 || t > 1 / 30) throw Error("Simulation step must be in (0, 1/30]. Use fixed substeps.");
		this.substep(e, t), this.time += t, this.steps++;
	}
	substep(e, t) {
		this.directory.ground !== this.ground && (this.directory.ground = this.ground, this.pressureSolver.invalidateGeometry()), this.updateTiles(e.sources);
		let n = 0;
		for (let r of e.sources) r.shape !== "mesh" && !this.sourceIds.has(r.id) && (n += this.sourceBricks(r, t));
		this.sourceIds = new Set(e.sources.map((e) => e.id)), n > 0 && (this.poolTarget = Math.max(this.poolTarget, Math.ceil((this.usedSlots + n) * 1.5))), this.poolTarget > this.poolSlots && this.growPool(this.poolTarget);
		let r = e.simulation, i = this.packScene(e), a = Ce(e.combustion, t), o = e.fuel ?? be;
		this.mayHaveFlame ||= o.enabled || e.sources.some((e) => e.flame > 0), this.uniformData.set([
			0,
			0,
			0,
			t,
			r.buoyancy,
			r.cooling,
			r.smokeWeight,
			r.velocityDamping,
			r.dissipation,
			r.vorticity,
			this.cutoff,
			Number(!this.mayHaveFlame),
			this.time,
			r.seed,
			0,
			0,
			Number(this.solidsStale),
			i.colliders,
			i.meshRecords,
			Number(this.ground),
			0,
			0,
			0,
			0,
			0,
			0,
			0,
			0
		]), this.uniformData.set([
			o.ignitionHeat,
			o.burnRate,
			Number(o.enabled),
			Number(this.predictorApronDirty)
		], 36), this.writeUniforms(), this.uploads.write(this.flameUniform, a.uniform), this.uploads.write(this.flameRamps, a.ramps);
		let s = new Uint32Array([0]);
		this.device.queue.writeBuffer(this.tiles.activeBricks, 0, s), this.device.queue.writeBuffer(this.tiles.zeroBricks, 0, s);
		let c = this.tiles.capacity * 64;
		this.device.queue.writeBuffer(this.tiles.activity, c * 4, new Uint32Array(this.tiles.capacity));
		let l = this.device.createCommandEncoder({ label: `Fluid step ${this.steps}` }), u = A(this.device, l, { label: "Brick allocation" }), d = (e, t = {}, n = {}) => this.encode(u, e, t, n);
		this.encodeAllocation(u, i.colliders > 0), u.end(), this.solidsStale = !1, u = A(this.device, l, { label: "Fluid transport and forces" }), this.encodeZeroing(u);
		let f = this.velocityScratch;
		d("advectVelocityWithBounds", {
			6: this.velocityBack,
			13: this.donors,
			19: f[1],
			29: f[0]
		}), d("correctVelocity", {
			3: this.velocityBack,
			5: this.donors,
			6: this.curl,
			20: f[0],
			21: f[1]
		});
		let p = this.curl, m = this.velocity, h = this.velocityBack;
		d("advectScalars", {
			6: this.fieldForward,
			13: this.donors
		}), d("evolveFields", {
			3: this.fieldForward,
			5: this.donors,
			6: this.fieldCorrected,
			16: this.expansionRate
		}), [this.field, this.fieldCorrected] = [this.fieldCorrected, this.field], this.smokeDivisor > 1 && (d("advectSmoke", {
			13: this.donors,
			16: this.smokePools[1]
		}), d("evolveSmoke", {
			3: this.smokePools[1],
			5: this.donors,
			16: this.smokePools[2]
		}), [this.smokePools[0], this.smokePools[2]] = [this.smokePools[2], this.smokePools[0]]), r.vorticity !== 0 && d("computeCurl", {
			1: p,
			6: m
		}), d("applyForces", {
			1: p,
			3: m,
			6: h
		}), d("computeDivergence", {
			1: h,
			7: this.divergence
		}), u.end();
		let [g, _] = this.pressure;
		this.latestPressure = this.pressureSolver.solve(l, [this.latestPressure, this.latestPressure === g ? _ : g], this.divergence, Ut), u = A(this.device, l, { label: "Fluid projection" });
		let v = this.curl;
		d("project", {
			1: h,
			4: this.latestPressure,
			6: v
		}), u.end(), this.curl = this.velocity, this.velocity = v;
		let y = this.activityRead();
		l.copyBufferToBuffer(this.tiles.activeBricks, 0, y, 0, 4), l.copyBufferToBuffer(this.poolState, 0, y, 4, 8), l.copyBufferToBuffer(this.tiles.activity, c * 4, y, B, this.tiles.capacity * 4), this.encodeSolverField(l), l.clearBuffer(this.poolState, 4, 4), this.device.queue.submit([l.finish()]), this.predictorApronDirty = !1, this.smokePredictorApronDirty = !1, this.readActivity(y);
	}
	solverField;
	get solverFieldTexture() {
		return this.velocityScratch[1];
	}
	showSolverField(e) {
		if (this.solverField = e, !e || !this.steps) return;
		let t = this.device.createCommandEncoder({ label: "Solver field view" });
		this.encodeSolverField(t), this.device.queue.submit([t.finish()]);
	}
	encodeSolverField(e) {
		if (!this.solverField) return;
		let t = A(this.device, e, { label: "Solver field view" });
		this.encode(t, "exportScalars", {
			4: this.solverField === "pressure" ? this.latestPressure : this.divergence,
			6: this.velocityScratch[1]
		}), t.end();
	}
	encode(e, t, n = {}, r = {}) {
		let i = this.pipelines.get(t), a = r.grid === "smoke" || bt.has(t), o = r.grid ? r.grid === "velocity" : yt.has(t), s = this.tiles, c = {
			...Object.fromEntries(Kt.map((e) => [qt[e], this.scene.get(e)])),
			0: a ? this.smokeUniform : o ? this.velocityUniform : this.fieldUniform,
			1: this.velocity,
			2: this.field,
			3: this.curl,
			4: this.latestPressure,
			8: this.sampler,
			11: this.noise?.texture,
			12: this.noise?.sampler,
			15: this.expansionRate,
			73: this.smoke,
			22: this.flameUniform,
			23: this.flameRamps,
			36: s.activity,
			37: s.activeBricks,
			39: s.brickState,
			41: s.activeBricks,
			43: this.dispatchArgs,
			44: s.pages,
			45: s.pages,
			46: this.freeSlots,
			47: this.poolState,
			48: s.zeroBricks,
			49: s.zeroBricks,
			51: this.growthUniform,
			57: s.blockRanks,
			63: s.records,
			64: this.tileTable,
			65: s.entries,
			66: s.brickRecords,
			71: this.solids,
			72: this.solids,
			67: s.brickRecords,
			69: s.entries,
			...n
		}, l = ht[t], u = t + ":" + l.map((e) => this.id(c[e])).join("|"), d = this.bindings.get(u);
		d || (d = this.device.createBindGroup({
			label: t,
			layout: i.getBindGroupLayout(0),
			entries: l.map((e) => {
				let n = c[e];
				if (!n) throw Error(`${t} has nothing bound at ${e}.`);
				return {
					binding: e,
					resource: kt(e) ? { buffer: n } : Ot(e).sampler ? n : n.createView()
				};
			})
		}), this.bindings.set(u, d)), e.setPipeline(i), e.setBindGroup(0, d);
		let f = s.capacity * 64;
		if (r.workgroups) e.dispatchWorkgroups(...r.workgroups);
		else if (bt.has(t)) e.dispatchWorkgroupsIndirect(this.dispatchArgs, t === "zeroSmokeBricks" ? z.zeroedBrick : z.brick);
		else if (_t.has(t)) {
			let n = t === "advectVelocityWithBounds" || t === "correctVelocity";
			e.dispatchWorkgroupsIndirect(this.dispatchArgs, o ? n ? z.velocityTall : z.velocity : z.field);
		} else vt.has(t) ? e.dispatchWorkgroupsIndirect(this.dispatchArgs, o ? z.zeroedVelocity : z.zeroedField) : t === "buildBricks" ? e.dispatchWorkgroups(Math.ceil(f / 256)) : t === "finishBricks" ? e.dispatchWorkgroups(1) : t === "buildSolids" ? this.solidsStale ? e.dispatchWorkgroups(Math.min(f, Wt), Math.ceil(f / Wt)) : e.dispatchWorkgroupsIndirect(this.dispatchArgs, z.zeroedBrick) : e.dispatchWorkgroups(Math.ceil(f / 64));
	}
	id(e) {
		if (!e) return -1;
		let t = this.ids.get(e);
		return t === void 0 && this.ids.set(e, t = this.nextId++), t;
	}
	activityRead() {
		let e = B + this.tiles.capacity * 4;
		this.activityReads = this.activityReads.filter((t) => t.size === e || (this.discardActivityRead(t), !1));
		let t = this.activityReads.pop();
		if (t) return t;
		let n = this.device.createBuffer({
			label: "Activity readback",
			size: e,
			usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
		});
		return this.activityBuffers.add(n), n;
	}
	discardActivityRead(e) {
		this.activityBuffers.delete(e), e.destroy();
	}
	releaseActivityReads() {
		for (let e of this.activityBuffers) e.destroy();
		this.activityBuffers.clear(), this.activityReads = [];
	}
	readActivity(e) {
		let t = this.steps, n = this.directory.coordinates, r = this.poolSlots, i = this.epoch;
		e.mapAsync(GPUMapMode.READ).then(() => {
			if (i !== this.epoch) {
				this.discardActivityRead(e);
				return;
			}
			let a = e.getMappedRange(), [o] = new Uint32Array(a, 0, 1), [s, c] = new Int32Array(a, 4, 2), l = new Uint32Array(a, B), u = [];
			for (let e = 0; e < l.length; e++) {
				let t = n[e];
				l[e] && t && u.push({
					tile: t,
					bricks: l[e]
				});
			}
			if (e.unmap(), this.activityReads.length < 8 && e.size === B + this.tiles.capacity * 4 ? this.activityReads.push(e) : this.discardActivityRead(e), t < this.contentStep || (this.contentStep = t, this.contentTiles = u, this.activeBrickCount = o, t < this.poolGrownAt)) return;
			this.usedSlots = r - s;
			let d = this.slotLimit();
			this.poolLimited = c > 0 && r >= d, c > 0 && r < d && (this.poolTarget = Math.max(this.poolTarget, Math.ceil((this.usedSlots + c) * 1.5), r + this.poolSide));
		}).catch(() => this.discardActivityRead(e));
	}
	async readBricks() {
		let e = this.directory.coordinates, t = this.tiles.capacity * 64, n = this.brickCells * this.voxelSize, r = this.device.createBuffer({
			label: "Brick readback",
			size: t * 4,
			usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
		}), i = this.device.createCommandEncoder({ label: "Read bricks" });
		i.copyBufferToBuffer(this.tiles.pages, 0, r, 0, t * 4), this.device.queue.submit([i.finish()]);
		try {
			await r.mapAsync(GPUMapMode.READ);
			let i = new Int32Array(r.getMappedRange().slice(0));
			r.unmap();
			let a = [];
			for (let r = 0; r < t; r++) {
				let t = e[Math.floor(r / 64)];
				if (!t || i[r] < 0) continue;
				let o = r % 64, s = [
					o & 3,
					o >> 2 & 3,
					o >> 4
				].map((e, r) => (t[r] * 4 + e) * n);
				a.push({
					min: s,
					max: s.map((e) => e + n)
				});
			}
			return a;
		} finally {
			r.destroy();
		}
	}
	dispose() {
		this.epoch++, this.releaseActivityReads(), this.pressureSolver?.dispose(), this.tiles && (this.releasePools(), this.destroyTiles(this.tiles), this.tileTable.destroy()), this.noise?.texture.destroy();
		for (let e of [
			this.fieldUniform,
			this.smokeUniform,
			this.velocityUniform,
			this.growthUniform,
			this.flameUniform,
			this.flameRamps,
			...this.scene.values(),
			this.dispatchArgs
		]) e.destroy();
		this.pipelines.clear();
	}
}, nn = class {
	geometry;
	positions;
	indices;
	positionVersion;
	indexVersion;
	vertices;
	cacheKey = "";
	cached;
	constructor(e) {
		let t = e.geometry, n = t.getAttribute("position"), r = t.index;
		if (e.type === "SkinnedMesh" || e.type === "InstancedMesh" || Object.keys(t.morphAttributes).length) throw Error("Mesh colliders require rigid, non-instanced geometry without morph targets.");
		if (!n || n.itemSize !== 3 || t.drawRange.start !== 0 || Number.isFinite(t.drawRange.count)) throw Error("Mesh colliders require complete triangle geometry with three-component positions.");
		let i = r?.count ?? n.count;
		if (!i || i % 3) throw Error("Mesh collider geometry must contain complete triangles.");
		this.geometry = t, this.positions = n, this.indices = r, this.positionVersion = "isInterleavedBufferAttribute" in n ? n.data.version : n.version, this.indexVersion = r?.version ?? 0, this.vertices = new Float64Array(i * 3);
		let a = /* @__PURE__ */ new Map(), o = new E(), s = new E(), c = new E(), l = 0;
		for (let e = 0; e < i; e += 3) {
			let t = [];
			for (let i = 0; i < 3; i++) {
				let a = r ? r.getX(e + i) : e + i;
				if (!Number.isInteger(a) || a < 0 || a >= n.count) throw Error("Mesh collider contains an invalid triangle index.");
				let o = [
					n.getX(a),
					n.getY(a),
					n.getZ(a)
				];
				if (!o.every(Number.isFinite)) throw Error("Mesh collider contains nonfinite positions.");
				this.vertices.set(o, (e + i) * 3), t.push(o.join(","));
			}
			if (o.fromArray(this.vertices, e * 3), s.fromArray(this.vertices, (e + 1) * 3), c.fromArray(this.vertices, (e + 2) * 3), s.sub(o).cross(c.sub(o)).lengthSq() !== 0) {
				l++;
				for (let e = 0; e < 3; e++) {
					let n = t[e], r = t[(e + 1) % 3], i = n < r, o = i ? `${n}|${r}` : `${r}|${n}`, s = a.get(o) ?? {
						count: 0,
						winding: 0
					};
					s.count++, s.winding += i ? 1 : -1, a.set(o, s);
				}
			}
		}
		if (!l || [...a.values()].some((e) => e.count !== 2 || e.winding !== 0)) throw Error("Mesh colliders require closed, consistently wound manifold surfaces. Weld matching seam positions and close open edges.");
	}
	voxelize(e, t, n, r) {
		let i = e.geometry.getAttribute("position"), a = i && ("isInterleavedBufferAttribute" in i ? i.data.version : i.version);
		if (e.geometry !== this.geometry || i !== this.positions || a !== this.positionVersion || e.geometry.index !== this.indices || (e.geometry.index?.version ?? 0) !== this.indexVersion || e.geometry.drawRange.start !== 0 || Number.isFinite(e.geometry.drawRange.count)) throw Error("Mesh collider geometry changed. Remove and recreate the collider after editing geometry.");
		let o = [
			...n,
			...r,
			...t.elements
		].join(",");
		if (o === this.cacheKey) return this.cached;
		let [s, c, l] = r, u = n.map((e, t) => e / r[t]), d = Array.from({ length: s * c }, () => []), f = this.vertices.slice(), p = new E();
		for (let e = 0; e < f.length; e += 3) p.fromArray(f, e).applyMatrix4(t), f[e] = (p.x + n[0] / 2) / u[0], f[e + 1] = p.y / u[1], f[e + 2] = (p.z + n[2] / 2) / u[2];
		let m = (e, t, n, r) => (e[0] - n) * (t[1] - r) - (e[1] - r) * (t[0] - n), h = (e, t) => t[1] > e[1] || t[1] === e[1] && t[0] < e[0];
		for (let e = 0; e < f.length; e += 9) {
			let t = Array.from(f.subarray(e, e + 3)), n = Array.from(f.subarray(e + 3, e + 6)), r = Array.from(f.subarray(e + 6, e + 9)), i = m(t, n, r[0], r[1]);
			if (i === 0) continue;
			let a = Math.sign(i);
			i < 0 && ([n, r] = [r, n], i = -i);
			let o = Math.max(0, Math.ceil(Math.min(t[0], n[0], r[0]) - .5)), l = Math.min(s - 1, Math.floor(Math.max(t[0], n[0], r[0]) - .5)), u = Math.max(0, Math.ceil(Math.min(t[1], n[1], r[1]) - .5)), p = Math.min(c - 1, Math.floor(Math.max(t[1], n[1], r[1]) - .5));
			for (let e = u; e <= p; e++) for (let c = o; c <= l; c++) {
				let o = [
					m(n, r, c + .5, e + .5),
					m(r, t, c + .5, e + .5),
					m(t, n, c + .5, e + .5)
				];
				o.some((e, i) => e < 0 || e === 0 && !h([
					n,
					r,
					t
				][i], [
					r,
					t,
					n
				][i])) || d[e * s + c].push({
					z: (o[0] * t[2] + o[1] * n[2] + o[2] * r[2]) / i,
					sign: a
				});
			}
		}
		let g = new Uint32Array(s * c * l);
		return d.forEach((e, t) => {
			e.sort((e, t) => e.z - t.z);
			let n = 0, r = 0;
			for (let i = 0; i < l; i++) {
				for (; r < e.length && e[r].z <= i + .5;) n += e[r++].sign;
				n !== 0 && (g[i * s * c + t] = 1);
			}
		}), this.cacheKey = o, this.cached = g, g;
	}
}, rn = class {
	samples;
	surfaceArea;
	geometry;
	positions;
	positionVersion;
	indices;
	indexVersion;
	constructor(e, t, n) {
		let r = e.geometry, i = r.getAttribute("position");
		if (e.type === "SkinnedMesh" || e.type === "InstancedMesh" || Object.keys(r.morphAttributes).length) throw Error("Mesh emitters require a rigid, non-instanced mesh without morph targets.");
		if (!i || i.itemSize !== 3) throw Error("Mesh emitter geometry needs a three-component position attribute.");
		this.geometry = r, this.positions = i, this.positionVersion = "isInterleavedBufferAttribute" in i ? i.data.version : i.version, this.indices = r.getIndex(), this.indexVersion = this.indices?.version ?? 0;
		let a = this.indices?.count ?? i.count;
		if (a % 3 != 0) throw Error("Mesh emitter geometry must contain complete triangles.");
		if (r.drawRange.start !== 0 || Number.isFinite(r.drawRange.count)) throw Error("Mesh emitters require complete geometry with no active draw range.");
		let o = new Float64Array(a / 3), s = new E(), c = new E(), l = new E(), u = new E(), d = new E(), f = (e) => {
			let t = e * 3;
			s.fromBufferAttribute(i, this.indices ? this.indices.getX(t) : t), c.fromBufferAttribute(i, this.indices ? this.indices.getX(t + 1) : t + 1), l.fromBufferAttribute(i, this.indices ? this.indices.getX(t + 2) : t + 2), u.subVectors(c, s).cross(d.subVectors(l, s));
		}, p = (e) => Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.z), m = 0;
		for (let e = 0; e < o.length; e++) {
			if (f(e), !p(s) || !p(c) || !p(l)) throw Error("Mesh emitter geometry contains nonfinite positions.");
			let t = u.length() * .5;
			if (!Number.isFinite(t)) throw Error("Mesh emitter triangle area exceeds the supported numeric range.");
			t > 1e-12 && (m += t), o[e] = m;
		}
		if (!(m > 0)) throw Error("Mesh emitter geometry has no nondegenerate triangles.");
		this.surfaceArea = m;
		let h = Math.min(8192, Math.max(256, Math.ceil(m / t ** 2 * 8))), g = n >>> 0, _ = () => (g = Math.imul(g, 1664525) + 1013904223 >>> 0, g / 4294967296);
		this.samples = [];
		let v = 0;
		for (let e = 0; e < h; e++) {
			let n = (e + .5) / h * m;
			for (; o[v] < n;) v++;
			f(v), u.normalize();
			let r = Math.sqrt(_()), i = _(), a = s.clone().multiplyScalar(1 - r).addScaledVector(c, r * (1 - i)).addScaledVector(l, r * i).addScaledVector(u, t * .75);
			this.samples.push({
				position: a,
				weight: 1 / h
			});
		}
	}
	assertUnchanged(e) {
		let t = e.geometry.getAttribute("position"), n = t && ("isInterleavedBufferAttribute" in t ? t.data.version : t.version);
		if (e.geometry !== this.geometry || t !== this.positions || n !== this.positionVersion || e.geometry.index !== this.indices || (e.geometry.index?.version ?? 0) !== this.indexVersion || e.geometry.drawRange.start !== 0 || Number.isFinite(e.geometry.drawRange.count)) throw Error("Mesh emitter geometry changed. Recreate the emitter after editing geometry.");
	}
}, an = [
	"beauty",
	"lifetime",
	"heat",
	"smoke",
	"velocity",
	"flame",
	"fuel",
	"vorticity",
	"expansion",
	"pressure",
	"divergence"
], on = {
	lifetime: {
		range: 1,
		signed: !1,
		unit: ""
	},
	heat: {
		range: 4,
		signed: !1,
		unit: ""
	},
	smoke: {
		range: 1,
		signed: !1,
		unit: ""
	},
	velocity: {
		range: 4,
		signed: !1,
		unit: "m/s"
	},
	flame: {
		range: 1,
		signed: !1,
		unit: ""
	},
	fuel: {
		range: 2,
		signed: !1,
		unit: ""
	},
	vorticity: {
		range: 50,
		signed: !1,
		unit: "1/s"
	},
	expansion: {
		range: 5,
		signed: !1,
		unit: "1/s"
	},
	pressure: {
		range: .5,
		signed: !0,
		unit: ""
	},
	divergence: {
		range: 10,
		signed: !0,
		unit: "1/s"
	}
};
function V(e, t, n) {
	if (!e || typeof e != "object" || Array.isArray(e)) throw Error(`${n} must be an options object.`);
	for (let r of Object.keys(e)) if (!t.includes(r)) throw Error(`Unknown ${n} option: ${r}.`);
}
function H(e, t, n = 0, r = 1e3) {
	if (typeof e != "number" || !Number.isFinite(e) || e < n || e > r) throw Error(`${t} must be a finite number from ${n} to ${r}.`);
	return e;
}
function U(e, t) {
	if (typeof e != "boolean") throw Error(`${t} must be a boolean.`);
	return e;
}
function W(e, t, n = -1e6, r = 1e6) {
	if (!Array.isArray(e) || e.length !== 3) throw Error(`${t} must contain three numbers.`);
	return e.map((e, i) => H(e, `${t}[${i}]`, n, r));
}
function sn(e, t) {
	let n = W(e, t), r = Math.hypot(...n);
	if (r === 0) throw Error(`${t} must be nonzero.`);
	let i = Math.abs(r - 1) < 1e-12 ? 1 : r;
	return n.map((e) => e === 0 ? 0 : e / i);
}
function cn(e, t) {
	if (!(typeof e == "string" && /^#[\da-f]{6}$/i.test(e)) && !(typeof e == "number" && Number.isInteger(e) && e >= 0 && e <= 16777215) && !(e instanceof te)) throw Error(`${t} must be a #RRGGBB string, RGB integer, or THREE.Color.`);
	let n = new te(e);
	if (![
		n.r,
		n.g,
		n.b
	].every((e) => Number.isFinite(e) && e >= 0 && e <= 1)) throw Error(`${t} must have finite RGB channels between zero and one.`);
	return `#${n.getHexString()}`;
}
var ln = {
	grid: {
		maxVoxels: 8e6,
		cutoff: .05,
		ground: !0
	},
	flame: {
		lifespan: 1.2,
		heatRate: 4,
		smokeRate: 2,
		expansionRate: 1,
		cooling: .62,
		color: "#ffffff",
		brightness: 1.4,
		opacity: .55,
		temperature: 3200,
		sootGlow: 1
	},
	smoke: {
		dissipation: .35,
		color: "#25292e",
		density: 2.5,
		scattering: .38,
		shadowDensity: 3.5
	},
	motion: {
		buoyancy: 1.6,
		smokeWeight: .12,
		damping: .1,
		vorticity: 3.2
	},
	fuel: { ...be },
	lighting: {
		illuminateScene: !0,
		intensity: 1
	},
	rendering: {
		filter: "cubic",
		raySteps: 256,
		halfResolution: !0,
		lightingDivisor: 4
	}
}, G = {
	simulation: { voxelSize: [.002, 4] },
	grid: {
		maxVoxels: [4096, 268435456],
		cutoff: [0, 1]
	},
	flame: {
		lifespan: [.01, 5],
		heatRate: [0, 20],
		smokeRate: [0, 20],
		expansionRate: [0, 20],
		cooling: [0, 20],
		brightness: [0, 20],
		opacity: [0, 20],
		temperature: [800, 1e4],
		sootGlow: [0, 5]
	},
	smoke: {
		dissipation: [0, 20],
		density: [0, 20],
		scattering: [-.9, .9],
		shadowDensity: [0, 20]
	},
	motion: {
		buoyancy: [0, 20],
		smokeWeight: [0, 20],
		damping: [0, 20],
		vorticity: [0, 20]
	},
	fuel: {
		ignitionHeat: [0, 100],
		burnRate: [0, 100]
	},
	lighting: { intensity: [0, 20] },
	rendering: { raySteps: [8, 1024] },
	emitter: {
		radius: [.01, 16],
		flame: [0, 1],
		rate: [0, 100],
		speed: [0, 50]
	},
	explosion: {
		radius: [.01, 16],
		outwardSpeed: [0, 50],
		period: [.01, 32],
		strength: [0, 1],
		flame: [0, 1],
		amount: [0, 100]
	},
	wind: { strength: [0, 50] },
	turbulence: {
		strength: [0, 50],
		scale: [.01, 32]
	},
	vortex: {
		strength: [-50, 50],
		radius: [.01, 32],
		lift: [-50, 50],
		inward: [0, 50]
	},
	radial: {
		strength: [-50, 50],
		radius: [.01, 32]
	},
	collider: {
		radius: [.01, 32],
		size: [.01, 64]
	}
}, un = [
	"trilinear",
	"quadratic",
	"cubic"
], dn = [
	"grid",
	"flame",
	"smoke",
	"motion",
	"fuel",
	"lighting",
	"rendering"
];
function fn(e, t = ln) {
	let n = structuredClone(t);
	for (let t of dn) {
		let r = e[t];
		if (r === void 0) continue;
		let i = n[t];
		V(r, Object.keys(i), t);
		for (let [e, n] of Object.entries(r)) {
			if (n === void 0) continue;
			let r = `${t}.${e}`, a = G[t][e];
			if (a) i[e] = H(n, r, ...a);
			else if (e === "color") i[e] = cn(n, r);
			else if (e === "lightingDivisor") {
				if (!At.includes(n)) throw Error(`${r} must be 1, 2 or 4.`);
				i[e] = n;
			} else if (e === "filter") {
				if (!un.includes(n)) throw Error(`${r} must be ${un.join(", ")}.`);
				i[e] = n;
			} else i[e] = U(n, r);
		}
	}
	if (!Number.isInteger(n.rendering.raySteps)) throw Error("rendering.raySteps must be an integer.");
	if (!Number.isInteger(n.grid.maxVoxels)) throw Error("grid.maxVoxels must be an integer.");
	return n;
}
function pn(e = {}) {
	V(e, [
		"voxelSize",
		"brickSize",
		"velocityDivisor",
		"smokeDivisor",
		"scalarMacCormack",
		"seed",
		...dn
	], "simulation");
	let t = H(e.seed ?? 1, "seed", 0, 4294967295);
	if (!Number.isInteger(t)) throw Error("seed must be an integer.");
	let n = H(e.voxelSize ?? .02, "voxelSize", ...G.simulation.voxelSize), r = e.brickSize ?? 16;
	if (!Nt.includes(r)) throw Error("brickSize must be 8, 16 or 32.");
	let i = e.velocityDivisor ?? 2;
	if (!jt.includes(i)) throw Error("velocityDivisor must be 1, 2 or 4.");
	let a = e.smokeDivisor ?? 1;
	if (!Mt.includes(a)) throw Error("smokeDivisor must be 1, 2 or 4.");
	return {
		voxelSize: n,
		brickSize: r,
		velocityDivisor: i,
		smokeDivisor: a,
		scalarMacCormack: U(e.scalarMacCormack ?? !0, "scalarMacCormack"),
		seed: t,
		...fn(e)
	};
}
function mn(e) {
	let t = {
		fire: {
			radius: .38,
			flame: 1,
			heatRate: 1.5,
			smokeRate: 0,
			speed: 1.4
		},
		jet: {
			radius: .22,
			flame: 1,
			heatRate: 2.5,
			smokeRate: 0,
			speed: 10
		},
		smoke: {
			radius: .4,
			flame: 0,
			heatRate: .85,
			smokeRate: 4,
			speed: 1.2
		},
		emitter: {
			radius: .3,
			flame: 0,
			heatRate: 0,
			smokeRate: 0,
			speed: 0
		}
	}[e];
	return {
		shape: {
			type: "sphere",
			radius: t.radius
		},
		active: !0,
		emission: {
			flame: t.flame,
			heatRate: t.heatRate,
			smokeRate: t.smokeRate,
			fuelRate: 0
		},
		velocity: e === "emitter" ? null : {
			direction: [
				0,
				1,
				0
			],
			speed: t.speed
		}
	};
}
function hn(e, t, n = !1) {
	V(e, [
		"shape",
		"active",
		"emission",
		"velocity"
	], "emitter");
	let r = structuredClone(t);
	if (e.active !== void 0 && (r.active = U(e.active, "active")), e.shape !== void 0) {
		if (V(e.shape, n ? [
			"type",
			"radius",
			"object"
		] : ["radius"], "shape"), n) {
			if (!("type" in e.shape) || !["sphere", "mesh"].includes(e.shape.type)) throw Error("shape.type must be sphere or mesh.");
			if (e.shape.type === "mesh") {
				if (!(e.shape.object instanceof re)) throw Error("shape.object must be a THREE.Mesh.");
				if ("radius" in e.shape) throw Error("Mesh source does not accept radius.");
				r.shape = { type: "mesh" };
			} else {
				if ("object" in e.shape) throw Error("Sphere source does not accept object.");
				r.shape = {
					type: "sphere",
					radius: H(e.shape.radius ?? .3, "shape.radius", ...G.emitter.radius)
				};
			}
		} else if ("radius" in e.shape && e.shape.radius !== void 0) {
			if (r.shape.type !== "sphere") throw Error("Mesh emitter shape cannot be reconfigured.");
			r.shape.radius = H(e.shape.radius, "shape.radius", ...G.emitter.radius);
		}
	}
	if (e.emission !== void 0) {
		V(e.emission, [
			"flame",
			"heatRate",
			"smokeRate",
			"fuelRate"
		], "emission");
		for (let t of [
			"flame",
			"heatRate",
			"smokeRate",
			"fuelRate"
		]) e.emission[t] !== void 0 && (r.emission[t] = H(e.emission[t], `emission.${t}`, ...t === "flame" ? G.emitter.flame : G.emitter.rate));
	}
	return e.velocity === null ? r.velocity = null : e.velocity !== void 0 && (V(e.velocity, ["direction", "speed"], "velocity"), r.velocity = {
		direction: e.velocity.direction === void 0 ? r.velocity?.direction ?? [
			0,
			1,
			0
		] : sn(e.velocity.direction, "velocity.direction"),
		speed: H(e.velocity.speed ?? r.velocity?.speed ?? 0, "velocity.speed", ...G.emitter.speed)
	}), r;
}
function gn(e = {}, t = {
	radius: .5,
	charge: {
		flame: 1,
		heat: 2,
		smoke: 0,
		fuel: 0
	},
	outwardSpeed: 8,
	variation: {
		period: .5,
		strength: 0
	}
}) {
	V(e, [
		"radius",
		"charge",
		"outwardSpeed",
		"variation"
	], "explosion");
	let n = structuredClone(t);
	if (e.radius !== void 0 && (n.radius = H(e.radius, "radius", ...G.explosion.radius)), e.outwardSpeed !== void 0 && (n.outwardSpeed = H(e.outwardSpeed, "outwardSpeed", ...G.explosion.outwardSpeed)), e.variation !== void 0 && (V(e.variation, ["period", "strength"], "explosion.variation"), e.variation.period !== void 0 && (n.variation.period = H(e.variation.period, "variation.period", ...G.explosion.period)), e.variation.strength !== void 0 && (n.variation.strength = H(e.variation.strength, "variation.strength", ...G.explosion.strength))), e.charge !== void 0) {
		V(e.charge, [
			"flame",
			"heat",
			"smoke",
			"fuel"
		], "charge");
		for (let t of [
			"flame",
			"heat",
			"smoke",
			"fuel"
		]) e.charge[t] !== void 0 && (n.charge[t] = H(e.charge[t], `charge.${t}`, ...t === "flame" ? G.explosion.flame : G.explosion.amount));
	}
	return n;
}
function _n(e, t) {
	let n = t?.type ?? ("type" in e ? e.type : void 0), r = n === "wind" ? [
		"direction",
		"strength",
		"active"
	] : n === "turbulence" ? [
		"strength",
		"scale",
		"active"
	] : n === "vortex" ? [
		"center",
		"axis",
		"strength",
		"radius",
		"lift",
		"inward",
		"active"
	] : [
		"center",
		"strength",
		"radius",
		"active"
	];
	V(e, t ? r : ["type", ...r], "force");
	let i = e, a = U(i.active ?? t?.active ?? !0, "force.active");
	if (n === "wind") {
		let e = t?.type === "wind" ? t : void 0;
		return {
			type: n,
			active: a,
			direction: sn(i.direction ?? e?.direction, "wind.direction"),
			strength: H(i.strength ?? e?.strength, "wind.strength", ...G.wind.strength)
		};
	}
	if (n === "turbulence") {
		let e = t?.type === "turbulence" ? t : void 0;
		return {
			type: n,
			active: a,
			strength: H(i.strength ?? e?.strength, "turbulence.strength", ...G.turbulence.strength),
			scale: H(i.scale ?? e?.scale, "turbulence.scale", ...G.turbulence.scale)
		};
	}
	if (n === "vortex" || n === "radial") {
		let e = t?.type === n ? t : void 0, r = {
			active: a,
			center: W(i.center ?? (e && "center" in e ? e.center : [
				0,
				0,
				0
			]), "force.center"),
			strength: H(i.strength ?? e?.strength, "force.strength", ...G[n].strength),
			radius: H(i.radius ?? (e && "radius" in e ? e.radius : 1), "force.radius", ...G[n].radius)
		};
		if (n === "radial") return {
			type: n,
			...r
		};
		let o = t?.type === "vortex" ? t : void 0;
		return {
			type: n,
			...r,
			axis: sn(i.axis ?? o?.axis ?? [
				0,
				1,
				0
			], "vortex.axis"),
			lift: H(i.lift ?? o?.lift ?? 0, "vortex.lift", ...G.vortex.lift),
			inward: H(i.inward ?? o?.inward ?? 0, "vortex.inward", ...G.vortex.inward)
		};
	}
	throw Error("force.type must be wind, turbulence, vortex or radial.");
}
function vn(e) {
	if (V(e, ["object", "shape"], "collider"), !(e.object instanceof ie)) throw Error("collider.object must be a THREE.Object3D.");
	let t = e.shape;
	if (!t || typeof t != "object" || Array.isArray(t)) throw Error("collider.shape must be an options object.");
	if (t.type === "sphere") return V(t, ["type", "radius"], "collider.shape"), {
		object: e.object,
		shape: {
			type: "sphere",
			radius: H(t.radius, "collider.shape.radius", ...G.collider.radius)
		}
	};
	if (t.type === "box") return V(t, ["type", "size"], "collider.shape"), {
		object: e.object,
		shape: {
			type: "box",
			size: W(t.size, "collider.shape.size", ...G.collider.size)
		}
	};
	if (t.type === "mesh") {
		if (V(t, ["type"], "collider.shape"), !(e.object instanceof re)) throw Error("Mesh collider object must be a THREE.Mesh.");
		return {
			object: e.object,
			shape: { type: "mesh" }
		};
	}
	throw Error("collider.shape.type must be sphere, box or mesh.");
}
//#endregion
//#region src/library/handles.ts
function K(e) {
	let t = structuredClone(e), n = (e) => {
		e && typeof e == "object" && (Object.values(e).forEach(n), Object.freeze(e));
	};
	return n(t), t;
}
function q(e, t) {
	e.updateWorldMatrix(!0, !1);
	let n = e.matrixWorld.elements;
	if (!n.every(Number.isFinite)) throw Error(`${t} has a nonfinite transform.`);
	let r = [
		0,
		4,
		8
	].map((e) => new E(n[e], n[e + 1], n[e + 2])), i = r.some((e) => Math.abs(e.lengthSq() - 1) > 1e-5), a = Math.abs(r[0].dot(r[1])) + Math.abs(r[0].dot(r[2])) + Math.abs(r[1].dot(r[2])) > 1e-5;
	if (i || a || e.matrixWorld.determinant() < 0) throw Error(`${t} requires unit world scale without reflection or shear. Set dimensions through options.`);
}
var J = class {
	removed = !1;
	host;
	constructor(e) {
		this.host = e;
	}
	assertAlive() {
		if (this.host.assertAlive(), this.removed) throw Error("This Fire Pro handle has been removed.");
	}
}, yn = class extends J {
	object = new ie();
	forces = /* @__PURE__ */ new Set();
	options;
	mesh;
	surface;
	transformCache;
	cachedSamples;
	cellSize;
	id;
	constructor(e, t, n, r, i = .1, a = 1) {
		super(e), this.id = t, this.cellSize = i, this.options = hn(n, r, !0), this.object.name = `Fire Pro ${t}`, n.shape?.type === "mesh" && (this.mesh = n.shape.object, q(this.mesh, "Mesh source"), this.surface = new rn(this.mesh, i, a), this.mesh.add(this.object));
	}
	getOptions() {
		return this.assertAlive(), K(this.options);
	}
	configure(e) {
		return this.assertAlive(), this.options = hn(e, this.options), this;
	}
	start() {
		return this.assertAlive(), this.options.active = !0, this;
	}
	stop() {
		return this.assertAlive(), this.options.active = !1, this;
	}
	remove() {
		if (!this.removed) {
			for (let e of this.forces) e.detachTarget(this);
			this.forces.clear(), this.removed = !0, this.object.removeFromParent(), this.host.detach(this);
		}
	}
	source(e = !1) {
		if (this.assertAlive(), !this.options.active && !e) return;
		q(this.object, "Emitter");
		let t = this.object.matrixWorld, n = new E().setFromMatrixPosition(t), r = new E();
		this.options.velocity && r.fromArray(this.options.velocity.direction).transformDirection(t).multiplyScalar(this.options.velocity.speed), this.mesh && this.surface.assertUnchanged(this.mesh);
		let i = !this.transformCache || t.elements.some((e, t) => e !== this.transformCache[t]);
		this.mesh && i && (this.transformCache = [...t.elements], this.cachedSamples = this.surface.samples.map((e) => ({
			position: e.position.clone().applyMatrix4(t).toArray(),
			weight: e.weight
		})));
		let a = this.options.shape.type === "sphere" ? [
			this.options.shape.radius,
			this.options.shape.radius,
			this.options.shape.radius
		] : [
			this.cellSize,
			this.cellSize,
			this.cellSize
		];
		return {
			id: this.id,
			shape: this.options.shape.type,
			position: n.toArray(),
			size: a,
			...this.options.emission,
			velocity: r.toArray(),
			velocityResponse: this.options.velocity ? 60 : 0,
			outwardSpeed: 0,
			samples: this.cachedSamples,
			surfaceArea: this.surface?.surfaceArea
		};
	}
}, bn = class extends J {
	object = new ie();
	options;
	id;
	constructor(e, t, n = {}) {
		super(e), this.id = t, this.options = gn(n), this.object.name = `Fire Pro ${t}`;
	}
	configure(e) {
		return this.assertAlive(), this.options = gn(e, this.options), this;
	}
	getOptions() {
		return this.assertAlive(), K(this.options);
	}
	trigger(e = {}) {
		this.assertAlive(), this.host.assertReady(), V(e, ["worldPosition"], "trigger"), q(this.object, "Explosion");
		let t = e.worldPosition === void 0 ? new E().setFromMatrixPosition(this.object.matrixWorld).toArray() : W(e.worldPosition, "worldPosition");
		return this.host.queueExplosion(this, t, structuredClone(this.options)), this;
	}
	remove() {
		this.removed || (this.removed = !0, this.object.removeFromParent(), this.host.detach(this));
	}
}, xn = class extends J {
	options;
	targets;
	constructor(e, t, n) {
		super(e), this.targets = n === void 0 ? void 0 : [...new Set(n)], this.options = _n(t);
	}
	configure(e) {
		return this.assertAlive(), this.options = _n(e, this.options), this;
	}
	getOptions() {
		return this.assertAlive(), K(this.options);
	}
	frame() {
		if (!this.options.active) return;
		let e = this.options, t = new E().fromArray("center" in e ? e.center : [
			0,
			0,
			0
		]), n = new E().fromArray(e.type === "wind" ? e.direction : e.type === "vortex" ? e.axis : [
			0,
			1,
			0
		]).normalize();
		return {
			type: e.type,
			sources: this.targets?.map((e) => e.source(!0)),
			center: t.toArray(),
			vector: n.toArray(),
			strength: e.strength,
			scale: e.type === "turbulence" ? e.scale : "radius" in e ? e.radius : 1,
			lift: e.type === "vortex" ? e.lift : 0,
			inward: e.type === "vortex" ? e.inward : 0
		};
	}
	detachTarget(e) {
		this.targets = this.targets?.filter((t) => t !== e), e.forces.delete(this);
	}
	remove() {
		this.removed || (this.removed = !0, this.targets?.forEach((e) => e.forces.delete(this)), this.host.detach(this));
	}
}, Sn = class extends J {
	options;
	meshCollider;
	maskKey = "";
	cachedMask;
	constructor(e, t) {
		super(e), this.options = t, q(t.object, "Collider"), t.shape.type === "mesh" && (this.meshCollider = new nn(t.object));
	}
	meshMask(e) {
		q(this.options.object, "Mesh collider");
		let t = this.options.object, n = t.matrixWorld, r = [...n.elements, ...e].join(",");
		if (r === this.maskKey) return this.cachedMask;
		t.geometry.computeBoundingBox();
		let i = new ee().copy(t.geometry.boundingBox).applyMatrix4(n), a = [
			0,
			1,
			2
		].map((t) => Math.floor(i.min.getComponent(t) / e[t]) - 1), o = [
			0,
			1,
			2
		].map((t) => Math.ceil(i.max.getComponent(t) / e[t]) + 1 - a[t]), s = new ne().makeTranslation(-(a[0] + o[0] / 2) * e[0], -a[1] * e[1], -(a[2] + o[2] / 2) * e[2]).multiply(n), c = o.map((t, n) => t * e[n]);
		return this.cachedMask = {
			mask: this.meshCollider.voxelize(t, s, c, o),
			lo: a,
			size: o
		}, this.maskKey = r, this.cachedMask;
	}
	frame(e) {
		let t = this.options.shape;
		if (t.type === "mesh") return {
			shape: "mesh",
			occupancy: this.meshMask(e)
		};
		q(this.options.object, "Collider");
		let n = this.options.object.matrixWorld, r = [
			0,
			1,
			2
		].map((e) => new E().setFromMatrixColumn(n, e).toArray()), i = t.type === "sphere" ? [
			t.radius,
			t.radius,
			t.radius
		] : t.size.map((e) => e * .5);
		return {
			shape: t.type,
			position: new E().setFromMatrixPosition(n).toArray(),
			size: i,
			axes: r
		};
	}
	remove() {
		this.removed || (this.removed = !0, this.host.detach(this));
	}
}, Cn = "// The renderer's compute passes: the lighting and occupancy pools (lighting.wgsl) and the\r\n// scene lights (scene-lights.wgsl). They read the field pool through the boxes'\r\n// page tables (volume-bricks.wgsl), and the simulation's bricks directly.\r\nstruct RenderParams {\r\n  grid: vec4f, // voxel size, log2 of the field brick size, shadow samples, flame opacity\r\n  optical: vec4f, // smoke extinction, fire brightness, shadow extinction, anisotropy\r\n  light: vec4f, // directional light direction, intensity\r\n  smoke: vec4f, // smoke albedo RGB, hot-soot contribution\r\n  fire: vec4f, // fire tint RGB, artistic temperature mapping\r\n};\r\n\r\n@group(0) @binding(0) var<uniform> u: RenderParams;\r\n@group(0) @binding(1) var fields: texture_3d<f32>;\r\n@group(0) @binding(2) var linearSampler: sampler;\r\n@group(0) @binding(8) var smokeDensity: texture_3d<f32>;\r\n@group(0) @binding(9) var pages: texture_2d<f32>;\r\n@group(0) @binding(10) var boxes: texture_2d<f32>;\r\n@group(0) @binding(11) var blackbodyLut: texture_2d<f32>;\r\n// The simulation's bricks (FluidSimulation.ts RenderBricks): each brick id's page, every\r\n// tile slot's coordinates and box, and the bricks that computed in the latest step, a\r\n// workgroup each (bricks.wgsl).\r\n@group(0) @binding(12) var<storage, read> brickPages: array<i32>;\r\n@group(0) @binding(13) var<storage, read> tileBoxes: array<vec4i>;\r\n@group(0) @binding(14) var<storage, read> activeBricks: array<u32>;\r\nfn fieldShift() -> u32 {\r\n  return u32(u.grid.y);\r\n}\r\n\r\n// A brick's edge in meters.\r\nfn brickSize() -> f32 {\r\n  return u.grid.x * exp2(u.grid.y);\r\n}\r\n\r\n// The world brick of brick id `id`, in a tile slot whose coordinates are `tile`.\r\nfn brickOfId(id: u32, tile: vec3i) -> vec3i {\r\n  let l = id & 63u;\r\n  return tile * 4 + vec3i(vec3u(l & 3u, (l >> 2u) & 3u, l >> 4u));\r\n}\r\n\r\n// A filtered field sample at world point `p`, or zero outside `box`.\r\nfn sampleWorld(box: FireProBox, p: vec3f) -> vec4f {\r\n  let size = brickSize();\r\n  if any(p < vec3f(box.origin) * size) || any(p > vec3f(box.origin + box.size) * size) {\r\n    return vec4f(0);\r\n  }\r\n  var f = fireProField(fields, linearSampler, pages, box, fieldShift(), p / u.grid.x);\r\n  if renderSmokeShift() < fieldShift() {\r\n    f.x = renderSmokeAt(box, p / u.grid.x);\r\n  }\r\n  return f;\r\n}\r\n\r\n// Integral of Beer transmission over a homogeneous segment. The series handles\r\n// vacuum/emission-only passes and avoids cancellation for optically thin wisps.\r\nfn integratedTransmission(extinction: f32, distance: f32, attenuation: f32) -> f32 {\r\n  let opticalDepth = extinction * distance;\r\n  if opticalDepth < .001 {\r\n    return distance * (1.0 - .5 * opticalDepth + opticalDepth * opticalDepth / 6.0);\r\n  }\r\n  return (1.0 - attenuation) / extinction;\r\n}\r\n\r\nfn emissionAt(f: vec4f) -> vec3f {\r\n  return fireProEmission(f, u.smoke, u.fire, u.optical, u.grid.w, blackbodyLut, linearSampler);\r\n}\r\n\r\n// Field and smoke pools share slot coordinates, with different cell counts per slot.\r\n// Infer the smoke lattice from their exact integer dimensions; no extra uniform is\r\n// needed by the scene-light and volume-light caches.\r\nfn renderSmokeShift() -> u32 {\r\n  return fireProSmokeShift(fields, smokeDensity, fieldShift());\r\n}\r\n\r\nfn renderSmokeAt(box: FireProBox, fieldPosition: vec3f) -> f32 {\r\n  let shift = renderSmokeShift();\r\n  let ratio = f32(1u << (fieldShift() - shift));\r\n  return fireProField(smokeDensity, linearSampler, pages, box, shift, fieldPosition / ratio).x;\r\n}\r\n", Y = "// Shared by the camera raymarch, volume lighting and surface-light reduction.\r\n// The lifetime/heat state is normalized VFX data. These coefficients are an artist\r\n// display mapping, while Planck/CIE spectra and volume transport remain separate.\r\n// Burning activity is a proxy for unresolved hot absorbing particles. Use the\r\n// same coefficient in j = sigma_a * B(T) and in Beer attenuation (Kirchhoff's\r\n// law); adding blackbody emission with zero absorption made thick fire additive.\r\n// The fields hold smoke, heat, flame lifetime and fuel; fuel is never drawn.\r\n// A flame's glow, from 0 to 1, at lifetime `life`: full until the last fifth of its life,\r\n// then fading out with it.\r\nfn fireProGlow(life: f32) -> f32 {\r\n  return clamp(life * 5.0, 0.0, 1.0);\r\n}\r\n\r\nfn fireProFlameAbsorption(field: vec4f, flameOpacity: f32) -> f32 {\r\n  return fireProGlow(field.z) * flameOpacity;\r\n}\r\n\r\nfn fireProExtinction(field: vec4f, optical: vec4f, flameOpacity: f32) -> f32 {\r\n  return max(0.0, field.x) * optical.x + fireProFlameAbsorption(field, flameOpacity);\r\n}\r\n\r\nfn fireProEmission(\r\n  field: vec4f,\r\n  smoke: vec4f,\r\n  fire: vec4f,\r\n  optical: vec4f,\r\n  flameOpacity: f32,\r\n  lut: texture_2d<f32>,\r\n  linearSampler: sampler\r\n) -> vec3f {\r\n  if optical.y <= 0.0 {\r\n    return vec3f(0);\r\n  }\r\n  // Smoke albedo splits its extinction into scattering and absorption. Burning\r\n  // particles add absorption/emission only; they do not scatter ambient light.\r\n  let absorption = (1.0 - smoke.xyz) * max(0.0, field.x) * optical.x;\r\n  let source = absorption * smoke.w + fireProFlameAbsorption(field, flameOpacity);\r\n  if all(source == vec3f(0)) {\r\n    return vec3f(0);\r\n  }\r\n  // Heat is normalized VFX state. A saturating response retains gradients in\r\n  // concentrated sources; the temperature setting is the asymptotic ceiling.\r\n  let heat = max(0.0, field.y);\r\n  let kelvin = 800.0 + heat / (heat + 2.0) * (fire.w - 800.0);\r\n  let size = f32(textureDimensions(lut).x);\r\n  let coordinate = (clamp((kelvin - 500.0) / 9500.0, 0.0, 1.0) * (size - 1.0) + .5) / size;\r\n  let spectrum = textureSampleLevel(lut, linearSampler, vec2f(coordinate, .5), 0);\r\n  let thermal = spectrum.rgb * exp2(clamp(spectrum.a, -24.0, 10.0));\r\n  // White retains the natural spectrum. Saturated artist colors progressively\r\n  // replace its chromaticity, without claiming to model chemical line spectra.\r\n  let tintPeak = max(fire.x, max(fire.y, fire.z));\r\n  let saturation = 1.0 - min(fire.x, min(fire.y, fire.z)) / max(tintPeak, .000001);\r\n  let peak = max(thermal.x, max(thermal.y, thermal.z));\r\n  let colored = mix(thermal * tintPeak, fire.xyz * peak, saturation);\r\n  return colored * source * optical.y;\r\n}\r\n", X = "// The renderer's view of the bricks (VolumeLighting.ts). It marches boxes of bricks, one\r\n// for each cluster of touching tiles with something to draw, none overlapping another.\r\n// Each box has a page table: the pages of its bricks (pool.wgsl), x fastest, from the\r\n// box's first entry of a 2D texture. Positions are in cells of the world lattice with\r\n// centers at .5: field cell c holds world points from c to c + 1 voxels.\r\n// `size` bricks from brick `origin`, their pages from page table entry `first`.\r\nstruct FireProBox {\r\n  origin: vec3i,\r\n  first: i32,\r\n  size: vec3i\r\n};\r\n\r\n// Boxes per row of the box texture, two texels each (VolumeLighting.ts BOX_ROW).\r\nconst FIRE_PRO_BOX_ROW: u32 = 256u;\r\n// log2 of the entries per row of the page table (VolumeLighting.ts PAGE_ROW).\r\nconst FIRE_PRO_PAGE_ROW: u32 = 12u;\r\nfn fireProBox(boxes: texture_2d<f32>, index: u32) -> FireProBox {\r\n  let texel = vec2u((index % FIRE_PRO_BOX_ROW) * 2u, index / FIRE_PRO_BOX_ROW);\r\n  let a = textureLoad(boxes, texel, 0);\r\n  let b = textureLoad(boxes, texel + vec2u(1u, 0u), 0);\r\n  return FireProBox(vec3i(a.xyz), i32(a.w), vec3i(b.xyz));\r\n}\r\n\r\n// The page of brick `brick`, or -1 outside the box or without a slot.\r\nfn fireProPage(pages: texture_2d<f32>, box: FireProBox, brick: vec3i) -> i32 {\r\n  let local = brick - box.origin;\r\n  if any(local < vec3i(0)) || any(local >= box.size) {\r\n    return -1;\r\n  }\r\n  let entry = u32(box.first + (local.z * box.size.y + local.y) * box.size.x + local.x);\r\n  let column = entry & ((1u << FIRE_PRO_PAGE_ROW) - 1u);\r\n  return i32(textureLoad(pages, vec2u(column, entry >> FIRE_PRO_PAGE_ROW), 0).x);\r\n}\r\n\r\n// The value of cell `cell` of a pool of `1 << shift`-cell bricks: zero in a brick without\r\n// a slot.\r\nfn fireProLoad(\r\n  pool: texture_3d<f32>,\r\n  pages: texture_2d<f32>,\r\n  box: FireProBox,\r\n  shift: u32,\r\n  cell: vec3i\r\n) -> vec4f {\r\n  let page = fireProPage(pages, box, cell >> vec3u(shift));\r\n  if page < 0 {\r\n    return vec4f(0);\r\n  }\r\n  return textureLoad(pool, poolOrigin(page, shift) + (cell & vec3i((1 << shift) - 1)), 0);\r\n}\r\n\r\n// A trilinear sample of a pool of `1 << shift`-cell bricks at `position`, in cells. A\r\n// sample based in a brick with a slot is one filtered fetch inside that slot; its apron\r\n// supplies the neighbors past the brick.\r\nfn fireProSample(\r\n  pool: texture_3d<f32>,\r\n  linearSampler: sampler,\r\n  pages: texture_2d<f32>,\r\n  box: FireProBox,\r\n  shift: u32,\r\n  position: vec3f\r\n) -> vec4f {\r\n  let base = vec3i(floor(position - .5));\r\n  let brick = base >> vec3u(shift);\r\n  let page = fireProPage(pages, box, brick);\r\n  if page >= 0 {\r\n    let texel = vec3f(poolOrigin(page, shift)) + position - vec3f(brick * (1 << shift));\r\n    return textureSampleLevel(pool, linearSampler, texel / vec3f(textureDimensions(pool)), 0);\r\n  }\r\n  // The base brick has no slot. Unless the sample reaches the cells after it, so is the\r\n  // sample empty; otherwise interpolate cell by cell.\r\n  let last = (1 << shift) - 1;\r\n  if all((base & vec3i(last)) < vec3i(last)) {\r\n    return vec4f(0);\r\n  }\r\n  let f = position - .5 - vec3f(base);\r\n  var value = vec4f(0);\r\n  for (var z = 0; z < 2; z++) {\r\n    for (var y = 0; y < 2; y++) {\r\n      for (var x = 0; x < 2; x++) {\r\n        let w = mix(1.0 - f, f, vec3f(f32(x), f32(y), f32(z)));\r\n        value += fireProLoad(pool, pages, box, shift, base + vec3i(x, y, z)) * (w.x * w.y * w.z);\r\n      }\r\n    }\r\n  }\r\n  return value;\r\n}\r\n\r\n// A filtered sample at `position`, in cells of `1 << shift`-cell bricks, clamped to the\r\n// box's outer cell centers like a clamp-to-edge sampler.\r\nfn fireProField(\r\n  fields: texture_3d<f32>,\r\n  linearSampler: sampler,\r\n  pages: texture_2d<f32>,\r\n  box: FireProBox,\r\n  shift: u32,\r\n  position: vec3f\r\n) -> vec4f {\r\n  let size = f32(1 << shift);\r\n  let lo = vec3f(box.origin) * size + .5;\r\n  let hi = vec3f(box.origin + box.size) * size - .5;\r\n  return fireProSample(fields, linearSampler, pages, box, shift, clamp(position, lo, hi));\r\n}\r\n\r\n// Field and smoke pools share slots. Their dimensions identify the smoke lattice.\r\nfn fireProPoolShift(fieldWidth: u32, width: u32, shift: u32) -> u32 {\r\n  let slots = fieldWidth / ((1u << shift) + 1u);\r\n  return firstLeadingBit(width / slots - 1u);\r\n}\r\n\r\nfn fireProSmokeShift(fields: texture_3d<f32>, smoke: texture_3d<f32>, shift: u32) -> u32 {\r\n  return fireProPoolShift(textureDimensions(fields).x, textureDimensions(smoke).x, shift);\r\n}\r\n\r\n// Pressure/divergence use velocity cells plus their apron inside a fine-grid\r\n// scratch slot. Logical brick size is independent of physical slot stride.\r\n// Clamp to the box as fireProField does, and interpolate missing base bricks explicitly.\r\nfn fireProSolverField(\r\n  pool: texture_3d<f32>,\r\n  linearSampler: sampler,\r\n  pages: texture_2d<f32>,\r\n  box: FireProBox,\r\n  poolShift: u32,\r\n  velocityShift: u32,\r\n  position: vec3f\r\n) -> f32 {\r\n  let side = i32(1u << velocityShift);\r\n  let lo = vec3f(box.origin * side) + .5;\r\n  let hi = vec3f((box.origin + box.size) * side) - .5;\r\n  let p = clamp(position, lo, hi);\r\n  let base = vec3i(floor(p - .5));\r\n  let brick = base >> vec3u(velocityShift);\r\n  let page = fireProPage(pages, box, brick);\r\n  if page >= 0 {\r\n    let texel = vec3f(poolOrigin(page, poolShift)) + p - vec3f(brick * side);\r\n    return textureSampleLevel(pool, linearSampler, texel / vec3f(textureDimensions(pool)), 0).x;\r\n  }\r\n  let f = p - .5 - vec3f(base);\r\n  var value = 0.0;\r\n  for (var z = 0; z < 2; z++) {\r\n    for (var y = 0; y < 2; y++) {\r\n      for (var x = 0; x < 2; x++) {\r\n        let cell = base + vec3i(x, y, z);\r\n        let neighbor = fireProPage(pages, box, cell >> vec3u(velocityShift));\r\n        if neighbor >= 0 {\r\n          let texel = poolOrigin(neighbor, poolShift) + (cell & vec3i(side - 1));\r\n          let w = mix(1.0 - f, f, vec3f(f32(x), f32(y), f32(z)));\r\n          value += textureLoad(pool, texel, 0).x * (w.x * w.y * w.z);\r\n        }\r\n      }\r\n    }\r\n  }\r\n  return value;\r\n}\r\n\r\n// Incident light at `position`, in lighting texels at the selected resolution, in a pool of\r\n// `1 << shift`-texel bricks (lighting.wgsl buildLighting). A sample based in a brick\r\n// without a slot is unlit and unshadowed: such bricks hold no smoke.\r\nfn fireProLight(\r\n  lighting: texture_3d<f32>,\r\n  linearSampler: sampler,\r\n  pages: texture_2d<f32>,\r\n  box: FireProBox,\r\n  shift: u32,\r\n  position: vec3f\r\n) -> vec4f {\r\n  let size = f32(1 << shift);\r\n  let lo = vec3f(box.origin) * size + .5;\r\n  let p = clamp(position, lo, vec3f(box.origin + box.size) * size - .5);\r\n  let brick = vec3i(floor(p - .5)) >> vec3u(shift);\r\n  let page = fireProPage(pages, box, brick);\r\n  if page < 0 {\r\n    return vec4f(0, 0, 0, 1);\r\n  }\r\n  let texel = vec3f(poolOrigin(page, shift)) + p - vec3f(brick * (1 << shift));\r\n  return textureSampleLevel(lighting,\r\n    linearSampler,\r\n    texel / vec3f(textureDimensions(lighting)),\r\n    0);\r\n}\r\n\r\n// Whether samples in the 8-cell block of field cell `cell`, in a brick of `1 << shift`\r\n// cells at `page`, can find flame (x) and anything visible (y): the block's flags in the\r\n// brick's slot of the occupancy pool (lighting.wgsl buildOccupancy).\r\nfn fireProOccupancy(occupancy: texture_3d<f32>, page: i32, shift: u32, cell: vec3i) -> vec2f {\r\n  let p = u32(page);\r\n  let slot = vec3u(p & 255u, (p >> 8u) & 255u, p >> 16u);\r\n  let block = vec3u(cell & vec3i((1 << shift) - 1)) >> vec3u(3u);\r\n  return textureLoad(occupancy, slot * (1u << (shift - 3u)) + block, 0).xy;\r\n}\r\n", wn = "// volume-common.wgsl supplies the shared uniform, field, sampler, bricks and optical model.\r\n@group(0) @binding(3) var lightOutput: texture_storage_3d<rgba16float, write>;\r\n@group(0) @binding(4) var occupancyOutput: texture_storage_3d<rg16float, write>;\r\n@group(0) @binding(5) var pageOutput: texture_storage_2d<r32float, write>;\r\n@group(0) @binding(7) var renderFieldOutput: texture_storage_3d<rgba16float, write>;\r\n@group(0) @binding(17) var renderSmokeOutput: texture_storage_3d<r16float, write>;\r\n// Write each brick's page into the page table of its box, every brick id a lane in rows of\r\n// 65535 workgroups. Bricks outside every box keep the -1 their entries start with.\r\n@compute @workgroup_size(64)\r\nfn exportPages(\r\n  @builtin(global_invocation_id) gid: vec3u,\r\n  @builtin(num_workgroups) groups: vec3u\r\n) {\r\n  let id = gid.x + gid.y * groups.x * 64u;\r\n  if id >= arrayLength(&brickPages) {\r\n    return;\r\n  }\r\n  let tile = tileBoxes[id >> 6u];\r\n  if tile.w < 0 {\r\n    return;\r\n  }\r\n  let box = fireProBox(boxes, u32(tile.w));\r\n  let local = brickOfId(id, tile.xyz) - box.origin;\r\n  if any(local < vec3i(0)) || any(local >= box.size) {\r\n    return;\r\n  }\r\n  let entry = u32(box.first + (local.z * box.size.y + local.y) * box.size.x + local.x);\r\n  let column = entry & ((1u << FIRE_PRO_PAGE_ROW) - 1u);\r\n  textureStore(\r\n    pageOutput, vec2u(column, entry >> FIRE_PRO_PAGE_ROW), vec4f(f32(brickPages[id]), 0, 0, 0),\r\n  );\r\n}\r\n\r\n// A brick with a slot inside its box: its id, page, box and world brick.\r\nstruct ListedBrick {\r\n  id: u32,\r\n  page: i32,\r\n  box: FireProBox,\r\n  brick: vec3i\r\n};\r\n\r\n// Brick `id`'s slot, box and place; false when it has no slot or lies in no box.\r\nfn slotted(id: u32, result: ptr<function, ListedBrick>) -> bool {\r\n  let page = brickPages[id];\r\n  let tile = tileBoxes[id >> 6u];\r\n  if page < 0 || tile.w < 0 {\r\n    return false;\r\n  }\r\n  let box = fireProBox(boxes, u32(tile.w));\r\n  let brick = brickOfId(id, tile.xyz);\r\n  let local = brick - box.origin;\r\n  if any(local < vec3i(0)) || any(local >= box.size) {\r\n    return false;\r\n  }\r\n  *result = ListedBrick(id, page, box, brick);\r\n  return true;\r\n}\r\n\r\n// The active brick of workgroup `group`, if it has a slot in a box.\r\nfn listed(group: vec3u, result: ptr<function, ListedBrick>) -> bool {\r\n  let index = listedBrick(group);\r\n  return index < activeBricks[0] && slotted(activeBricks[1u + index], result);\r\n}\r\n\r\n// A rendering-only copy: smoke gets the separable [1,2,1]/4 filter in each axis;\r\n// heat, flame lifetime and fuel retain their original values. Eight half-cell-offset\r\n// trilinear fetches evaluate the 27-cell stencil. Read world neighbors through the\r\n// page table, never adjacent pool slots. Write each slot's apron too so subsequent\r\n// camera and shadow sampling needs only the usual single filtered fetch.\r\n@compute @workgroup_size(64)\r\nfn smoothSmoke(\r\n  @builtin(workgroup_id) group: vec3u,\r\n  @builtin(num_workgroups) groups: vec3u,\r\n  @builtin(local_invocation_index) lane: u32\r\n) {\r\n  var work: ListedBrick;\r\n  if !listed(group, &work) {\r\n    return;\r\n  }\r\n  let shift = fieldShift();\r\n  let side = 1u << shift;\r\n  let edge = side + 1u;\r\n  let origin = poolOrigin(work.page, shift);\r\n  let first = work.brick * i32(side);\r\n  // Fine-grid dispatches distribute independent outputs across groups in X;\r\n  // Y/Z still identify the brick. Each texel keeps its original eight-tap sum.\r\n  for (var index = group.x * 64u + lane; index < edge * edge * edge; index += groups.x * 64u) {\r\n    let local = vec3i(vec3u(index % edge, (index / edge) % edge, index / (edge * edge)));\r\n    let cell = first + local;\r\n    let original = fireProLoad(fields, pages, work.box, shift, cell);\r\n    var density = 0.0;\r\n    for (var corner = 0u; corner < 8u; corner++) {\r\n      let offset = vec3f(vec3u(corner, corner >> 1u, corner >> 2u) & vec3u(1u));\r\n      density += fireProField(smokeDensity,\r\n        linearSampler,\r\n        pages,\r\n        work.box,\r\n        shift,\r\n        vec3f(cell) + offset).x;\r\n    }\r\n    textureStore(renderFieldOutput, origin + local, vec4f(max(0.0, density * .125), original.yzw));\r\n  }\r\n}\r\n\r\n// The same [1,2,1]/4 filter evaluated at coarse smoke cell centers, including aprons.\r\n// Independent 64-lane chunks avoid smoothing and copying every fine-grid cell.\r\n@compute @workgroup_size(64)\r\nfn smoothCoarseSmoke(\r\n  @builtin(workgroup_id) group: vec3u,\r\n  @builtin(num_workgroups) groups: vec3u,\r\n  @builtin(local_invocation_index) lane: u32\r\n) {\r\n  var work: ListedBrick;\r\n  if !listed(group, &work) {\r\n    return;\r\n  }\r\n  let shift = renderSmokeShift();\r\n  let side = 1u << shift;\r\n  let edge = side + 1u;\r\n  let origin = poolOrigin(work.page, shift);\r\n  let first = work.brick * i32(side);\r\n  for (var index = group.x * 64u + lane; index < edge * edge * edge; index += groups.x * 64u) {\r\n    let local = vec3i(vec3u(index % edge, (index / edge) % edge, index / (edge * edge)));\r\n    let cell = first + local;\r\n    var density = 0.0;\r\n    for (var corner = 0u; corner < 8u; corner++) {\r\n      let offset = vec3f(vec3u(corner, corner >> 1u, corner >> 2u) & vec3u(1u));\r\n      density += fireProField(smokeDensity, linearSampler, pages, work.box, shift,\r\n        vec3f(cell) + offset).x;\r\n    }\r\n    textureStore(renderSmokeOutput, origin + local, vec4f(max(0.0, density * .125), 0, 0, 0));\r\n  }\r\n}\r\n\r\n// Smoothing can put density into a populated slot's apron even when the brick it\r\n// represents has no slot. Include those donors in the conservative occupancy bound.\r\nfn cachedSmokeCell(box: FireProBox, shift: u32, cell: vec3i) -> f32 {\r\n  let brick = cell >> vec3u(shift);\r\n  let local = cell & vec3i((1 << shift) - 1);\r\n  let page = fireProPage(pages, box, brick);\r\n  if page >= 0 {\r\n    return textureLoad(smokeDensity, poolOrigin(page, shift) + local, 0).x;\r\n  }\r\n  for (var m = 1u; m < 8u; m++) {\r\n    let axes = (vec3u(m) & vec3u(1u, 2u, 4u)) != vec3u(0);\r\n    if any(axes & (local != vec3i(0))) {\r\n      continue;\r\n    }\r\n    let step = select(vec3i(0), vec3i(1), axes);\r\n    let previous = fireProPage(pages, box, brick - step);\r\n    if previous >= 0 {\r\n      return textureLoad(smokeDensity,\r\n        poolOrigin(previous, shift) + local + step * (1 << shift), 0).x;\r\n    }\r\n  }\r\n  return 0.0;\r\n}\r\n\r\n// A workgroup per active brick classifies its 8-cell blocks, each with the cubic\r\n// reconstruction's two-cell halo: x is 1 when any cell has flame glow above the camera's\r\n// .002 cutoff, y conservatively bounds smoke + glow on their respective grids. Positive reconstruction\r\n// weights cannot exceed the largest donor, and glow only rises with lifetime, so the\r\n// camera skips blocks with\r\n// y = 0 and reconstructs flame-free fields (x = 0) with trilinear filtering. The halo\r\n// is whole 2³-cell units, which never straddle bricks. Workgroup memory starts zeroed.\r\nvar<workgroup> occupied: atomic<u32>;\r\nvar<workgroup> smokeMaximum: atomic<u32>;\r\nvar<workgroup> glowMaximum: atomic<u32>;\r\n@compute @workgroup_size(64)\r\nfn buildOccupancy(\r\n  @builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_index) lane: u32\r\n) {\r\n  var work: ListedBrick;\r\n  // Every lane takes the same branch: the brick is the workgroup's.\r\n  if !listed(group, &work) {\r\n    return;\r\n  }\r\n  let shift = fieldShift();\r\n  let smokeShift = renderSmokeShift();\r\n  let coarse = smokeShift < shift;\r\n  let ratio = f32(1u << (shift - smokeShift));\r\n  let perSide = 1u << (shift - 3u);\r\n  let p = u32(work.page);\r\n  let slot = vec3u(p & 255u, (p >> 8u) & 255u, p >> 16u) * perSide;\r\n  let first = work.brick * (1 << shift);\r\n  for (var block = 0u; block < perSide * perSide * perSide; block++) {\r\n    let b = vec3u(block % perSide, (block / perSide) % perSide, block / (perSide * perSide));\r\n    // Six units of 2³ cells per axis: the block's four and one each side.\r\n    let origin = first + vec3i(b * 8u) - 2;\r\n    var laneGlow = 0.0;\r\n    for (var unit = lane; unit < 216u; unit += 64u) {\r\n      // Both flags set: nothing left to find.\r\n      if atomicLoad(&occupied) == 3u {\r\n        break;\r\n      }\r\n      let cell = origin + vec3i(vec3u(unit % 6u, (unit / 6u) % 6u, unit / 36u) * 2u);\r\n      let page = fireProPage(pages, work.box, cell >> vec3u(shift));\r\n      if page < 0 {\r\n        continue;\r\n      }\r\n      let texel = poolOrigin(page, shift) + (cell & vec3i((1 << shift) - 1));\r\n      var flags = 0u;\r\n      for (var corner = 0u; corner < 8u; corner++) {\r\n        let offset = vec3i(vec3u(corner, corner >> 1u, corner >> 2u) & vec3u(1u));\r\n        let f = textureLoad(fields, texel + offset, 0);\r\n        let glow = fireProGlow(f.z);\r\n        let smoke = select(f.x, 0.0, coarse);\r\n        flags |= select(0u, 1u, glow > .002) | select(0u, 2u, smoke + glow > .002);\r\n        if coarse {\r\n          laneGlow = max(laneGlow, glow);\r\n        }\r\n      }\r\n      if flags != 0u {\r\n        atomicOr(&occupied, flags);\r\n      }\r\n    }\r\n    if coarse {\r\n      if laneGlow > 0.0 {\r\n        atomicMax(&glowMaximum, bitcast<u32>(laneGlow));\r\n      }\r\n      // Every trilinear smoke donor in the block/halo. A sum of independent maxima\r\n      // is conservative even when smoke and flame peak at different positions.\r\n      let lo = vec3i(floor(vec3f(origin) / ratio - .5));\r\n      let hi = vec3i(floor(vec3f(origin + 12) / ratio - .5)) + 1;\r\n      let size = vec3u(hi - lo + 1);\r\n      let smokeSide = 1 << smokeShift;\r\n      let boxLo = work.box.origin * smokeSide;\r\n      let boxHi = (work.box.origin + work.box.size) * smokeSide - 1;\r\n      var laneSmoke = 0.0;\r\n      for (var i = lane; i < size.x * size.y * size.z; i += 64u) {\r\n        let cell = lo + vec3i(vec3u(i % size.x, (i / size.x) % size.y, i / (size.x * size.y)));\r\n        let density = cachedSmokeCell(work.box, smokeShift, clamp(cell, boxLo, boxHi));\r\n        laneSmoke = max(laneSmoke, density);\r\n      }\r\n      if laneSmoke > 0.0 {\r\n        atomicMax(&smokeMaximum, bitcast<u32>(laneSmoke));\r\n      }\r\n    }\r\n    workgroupBarrier();\r\n    if lane == 0u {\r\n      var flags = atomicLoad(&occupied);\r\n      let maxSmoke = bitcast<f32>(atomicLoad(&smokeMaximum));\r\n      let maxGlow = bitcast<f32>(atomicLoad(&glowMaximum));\r\n      if coarse && maxSmoke + maxGlow > .002 {\r\n        flags |= 2u;\r\n      }\r\n      textureStore(occupancyOutput, slot + b, vec4f(f32(flags & 1u), f32(flags >> 1u), 0, 0));\r\n      atomicStore(&occupied, 0u);\r\n      atomicStore(&smokeMaximum, 0u);\r\n      atomicStore(&glowMaximum, 0u);\r\n    }\r\n    workgroupBarrier();\r\n  }\r\n}\r\n\r\n// How far `p` lies from the box's faces along `direction`.\r\nfn exitDistance(box: FireProBox, p: vec3f, direction: vec3f) -> f32 {\r\n  let size = brickSize();\r\n  let edge = select(vec3f(box.origin), vec3f(box.origin + box.size), direction > vec3f(0)) * size;\r\n  // A parallel axis cannot limit the exit distance. Substituting a positive\r\n  // epsilon made axis-aligned lights exit immediately through the wrong face.\r\n  let moving = abs(direction) > vec3f(.000001);\r\n  let distances = select(vec3f(1e30), (edge - p) / select(vec3f(1), direction, moving), moving);\r\n  return max(0.0, min(distances.x, min(distances.y, distances.z)));\r\n}\r\n\r\n// Incident light at the center of a lighting texel at world point `p`: the sun's\r\n// transmittance through the box to its edge, and a coarse isotropic glow from the fire\r\n// around it.\r\nfn incidentLight(box: FireProBox, p: vec3f) -> vec4f {\r\n  let localField = sampleWorld(box, p);\r\n  if localField.x + fireProGlow(localField.z) < .00001 {\r\n    return vec4f(0, 0, 0, 1);\r\n  }\r\n  let sun = normalize(u.light.xyz);\r\n  let count = u32(u.grid.z);\r\n  let ds = exitDistance(box, p, sun) / f32(count);\r\n  var opticalDepth = 0.0;\r\n  if u.light.w > 0.0 {\r\n    for (var i = 0u; i < count; i++) {\r\n      let f = sampleWorld(box, p + sun * ((f32(i) + .5) * ds));\r\n      opticalDepth += (max(0.0, f.x) * u.optical.z + fireProFlameAbsorption(f, u.grid.w)) * ds;\r\n      if opticalDepth > 9.0 {\r\n        break;\r\n      }\r\n    }\r\n  }\r\n  // Coarse isotropic incident fire radiance. Six rotated directions, growing\r\n  // integration intervals, and Beer attenuation; this is a local approximation.\r\n  let directions = array<vec3f, 6>(\r\n    vec3f(.36, .48, -.8), vec3f(-.36, -.48, .8),\r\n    vec3f(-.8, .6, 0), vec3f(.8, -.6, 0),\r\n    vec3f(.48, .64, .6), vec3f(-.48, -.64, -.6)\r\n  );\r\n  var glow = vec3f(0);\r\n  if u.optical.y > 0.0 && localField.x > .00001 {\r\n    for (var direction = 0u; direction < 6u; direction++) {\r\n      var t = 0.0;\r\n      var interval = .075;\r\n      var transmission = 1.0;\r\n      for (var step = 0u; step < 6u; step++) {\r\n        let f = sampleWorld(box, p + directions[direction] * (t + interval * .5));\r\n        let extinction = fireProExtinction(f, u.optical, u.grid.w);\r\n        let attenuation = exp(-extinction * interval);\r\n        glow += transmission * emissionAt(f) * integratedTransmission(extinction,\r\n          interval,\r\n          attenuation) / 6.0;\r\n        transmission *= attenuation;\r\n        t += interval;\r\n        interval *= 1.65;\r\n      }\r\n    }\r\n  }\r\n  return vec4f(glow, exp(-opticalDepth));\r\n}\r\n\r\n// Light a brick's slot of the selected lighting lattice, with an apron\r\n// holding the first texels of the bricks after it, so the camera's filtered samples stay\r\n// in the slot (volume-bricks.wgsl fireProLight). The workgroup's lanes share the texels.\r\n// A build of every brick lights each texel once: a brick's first texels also fill the\r\n// aprons of the bricks before it, and its apron takes only texels of bricks without a slot.\r\nfn lightSlot(work: ListedBrick, lane: u32, every: bool) {\r\n  let shift = fireProPoolShift(textureDimensions(fields).x, textureDimensions(lightOutput).x, fieldShift());\r\n  let side = 1u << shift;\r\n  let edge = side + 1u;\r\n  let origin = poolOrigin(work.page, shift);\r\n  let first = work.brick * i32(side);\r\n  let texel = u.grid.x * f32(1u << (fieldShift() - shift));\r\n  for (var index = lane; index < edge * edge * edge; index += 64u) {\r\n    let local = vec3u(index % edge, (index / edge) % edge, index / (edge * edge));\r\n    let past = vec3i(local == vec3u(side));\r\n    if every && any(past != vec3i(0)) && fireProPage(pages, work.box, work.brick + past) >= 0 {\r\n      continue;\r\n    }\r\n    let light = incidentLight(work.box, (vec3f(first + vec3i(local)) + .5) * texel);\r\n    textureStore(lightOutput, origin + vec3i(local), light);\r\n    if !every || any(past != vec3i(0)) {\r\n      continue;\r\n    }\r\n    for (var m = 1u; m < 8u; m++) {\r\n      let axes = (vec3u(m) & vec3u(1u, 2u, 4u)) != vec3u(0);\r\n      if any(axes & (local != vec3u(0))) {\r\n        continue;\r\n      }\r\n      let step = select(vec3i(0), vec3i(1), axes);\r\n      let page = fireProPage(pages, work.box, work.brick - step);\r\n      if page >= 0 {\r\n        textureStore(lightOutput, poolOrigin(page, shift) + vec3i(local) + step * i32(side), light);\r\n      }\r\n    }\r\n  }\r\n}\r\n\r\n// A workgroup per active brick.\r\n@compute @workgroup_size(64)\r\nfn buildLighting(\r\n  @builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_index) lane: u32\r\n) {\r\n  var work: ListedBrick;\r\n  if listed(group, &work) {\r\n    lightSlot(work, lane, true);\r\n  }\r\n}\r\n\r\n// The bricks the latest step zeroed, a workgroup each: a count, then each brick's id and\r\n// its page, the top bit marking a slot given that step (fluid-allocation.wgsl zeroBrick).\r\n@group(0) @binding(6) var<storage, read> zeroedBricks: array<u32>;\r\n// Light the slots the latest step gave out at once: until the next full build they would\r\n// hold the light of the bricks that had them before.\r\n@compute @workgroup_size(64)\r\nfn lightFresh(\r\n  @builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_index) lane: u32\r\n) {\r\n  let index = listedBrick(group);\r\n  if index >= zeroedBricks[0] || (zeroedBricks[2u + 2u * index] & 0x80000000u) == 0u {\r\n    return;\r\n  }\r\n  var work: ListedBrick;\r\n  if slotted(zeroedBricks[1u + 2u * index], &work) {\r\n    lightSlot(work, lane, false);\r\n  }\r\n}\r\n", Tn = {
	exportPages: [
		5,
		10,
		12,
		13
	],
	smoothSmoke: [
		0,
		1,
		2,
		7,
		8,
		9,
		10,
		12,
		13,
		14
	],
	smoothCoarseSmoke: [
		0,
		1,
		2,
		8,
		9,
		10,
		12,
		13,
		14,
		17
	],
	buildOccupancy: [
		0,
		1,
		4,
		8,
		9,
		10,
		12,
		13,
		14
	],
	buildLighting: [
		0,
		1,
		2,
		3,
		8,
		9,
		10,
		11,
		12,
		13,
		14
	],
	lightFresh: [
		0,
		1,
		2,
		3,
		6,
		8,
		9,
		10,
		11,
		12,
		13
	]
}, En = { collectLights: [
	0,
	1,
	2,
	8,
	11,
	12,
	13,
	14,
	15,
	16
] }, Dn = /* @__PURE__ */ new Set([
	6,
	12,
	13,
	14,
	15
]), On = {
	3: ["rgba16float", "3d"],
	4: ["rg16float", "3d"],
	5: ["r32float", "2d"],
	7: ["rgba16float", "3d"],
	17: ["r16float", "3d"]
};
function kn(e) {
	let t = {
		binding: e,
		visibility: GPUShaderStage.COMPUTE
	};
	if (e === 0) t.buffer = { type: "uniform" };
	else if (e === 16) t.buffer = { type: "storage" };
	else if (Dn.has(e)) t.buffer = { type: "read-only-storage" };
	else if (e === 2) t.sampler = { type: "filtering" };
	else if (e in On) {
		let [n, r] = On[e];
		t.storageTexture = {
			access: "write-only",
			format: n,
			viewDimension: r
		};
	} else if (e === 1 || e === 8) t.texture = { viewDimension: "3d" };
	else if (e === 9 || e === 10) t.texture = {
		viewDimension: "2d",
		sampleType: "unfilterable-float"
	};
	else if (e === 11) t.texture = { viewDimension: "2d" };
	else throw Error(`Unknown render binding ${e}.`);
	return t;
}
function An(e, t, n, r) {
	let i = e.createBindGroupLayout({
		label: n,
		entries: r.map(kn)
	});
	return e.createComputePipelineAsync({
		label: n,
		layout: e.createPipelineLayout({ bindGroupLayouts: [i] }),
		compute: {
			module: t,
			entryPoint: n
		}
	});
}
//#endregion
//#region src/engine/VolumeLighting.ts
var Z = 256, Q = 4096, jn = 65535, Mn = class e {
	device;
	uniform;
	sampler;
	blackbodyTexture;
	boxes;
	pages;
	tiles;
	occupancy;
	light;
	fields;
	smoke;
	boxList = [];
	version = -1;
	pipelines;
	stale = !0;
	lastStep = -1;
	lastLightStep = -1;
	occupancyStep = -1;
	lastSettings = "";
	groups = /* @__PURE__ */ new Map();
	constructor(e, t, n, r) {
		this.device = e, this.uniform = t, this.sampler = n, this.blackbodyTexture = r;
	}
	static async create(t, n, r, i) {
		let a = new e(t, n, r, i), o = t.createShaderModule({
			label: "Volume lighting and occupancy",
			code: [
				Y,
				M,
				X,
				j,
				Cn,
				wn
			].join("\n")
		}), s = (await o.getCompilationInfo()).messages.filter((e) => e.type === "error");
		if (s.length) throw Error(s.map((e) => `Lighting WGSL ${e.lineNum}: ${e.message}`).join("\n"));
		let c = Object.keys(Tn), l = await Promise.all(c.map((e) => An(t, o, e, Tn[e])));
		return a.pipelines = Object.fromEntries(c.map((e, t) => [e, l[t]])), a;
	}
	invalidate() {
		this.lastSettings = "";
	}
	get memoryBytes() {
		let e = (e, t) => e ? e.width * e.height * e.depthOrArrayLayers * t : 0;
		return e(this.boxes, 16) + e(this.pages, 4) + e(this.occupancy, 4) + e(this.light, 8) + (this.tiles?.size ?? 0);
	}
	sync(e) {
		let t = e.renderBricks;
		if (t.version === this.version) return !1;
		this.version = t.version, this.boxList = t.boxes;
		let n = this.device, r = Math.max(1, Math.ceil(t.boxes.length / Z));
		this.boxes?.height !== r && (this.boxes?.destroy(), this.boxes = n.createTexture({
			label: "Render boxes",
			size: [Z * 2, r],
			format: "rgba32float",
			usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST
		}));
		let i = new Float32Array(Z * 8 * r), a = 0;
		t.boxes.forEach((e, t) => {
			let n = e.hi.map((t, n) => t - e.lo[n] + 1);
			i.set([
				...e.lo,
				a,
				...n,
				0
			], t * 8), a += n[0] * n[1] * n[2];
		}), n.queue.writeTexture({ texture: this.boxes }, i, { bytesPerRow: Z * 32 }, [Z * 2, r]);
		let o = Math.max(1, Math.ceil(a / Q));
		if (o > n.limits.maxTextureDimension2D) throw Error("The simulation spans more bricks than the renderer can address.");
		return (!this.pages || this.pages.height < o) && (this.pages?.destroy(), this.pages = n.createTexture({
			label: "Render page tables",
			size: [Q, o],
			format: "r32float",
			usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_DST
		})), n.queue.writeTexture({ texture: this.pages }, new Float32Array(Q * o).fill(-1), { bytesPerRow: Q * 4 }, [Q, o]), (!this.tiles || this.tiles.size < t.tiles.byteLength) && (this.tiles?.destroy(), this.tiles = n.createBuffer({
			label: "Render tiles",
			size: Math.max(16, t.tiles.byteLength),
			usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
		})), n.queue.writeBuffer(this.tiles, 0, t.tiles), this.groups.clear(), this.stale = !0, !0;
	}
	sizePools(e, t) {
		let { field: n, brickCells: r } = e, i = r + 1, a = [
			n.width,
			n.height,
			n.depthOrArrayLayers
		].map((e) => e / i), o = (e, t, n) => this.device.createTexture({
			label: e,
			dimension: "3d",
			size: a.map((e) => e * t),
			format: n,
			usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING
		}), s = (e, t) => e?.width === a[0] * t && e.height === a[1] * t && e.depthOrArrayLayers === a[2] * t, c = !1, l = e.smoke !== n, u = l ? n : e.renderScratch, d = l ? e.renderSmokeScratch : u;
		if (this.fields !== u || this.smoke !== d) {
			let e = (e, t) => e?.width === t.width && e.height === t.height && e.depthOrArrayLayers === t.depthOrArrayLayers;
			c = !e(this.fields, u) || !e(this.smoke, d) || this.fields === this.smoke != (u === d), this.smoke !== d && this.groups.clear(), this.fields = u, this.smoke = d;
		}
		let f = r / 8;
		s(this.occupancy, f) || (this.occupancy?.destroy(), this.occupancy = o("Brick block flags", f, "rg16float"), c = !0);
		let p = r / t + 1;
		return s(this.light, p) || (this.light?.destroy(), this.light = o("Incident volume lighting", p, "rgba16float"), c = !0), c && this.groups.clear(), c;
	}
	encode(e, t, n, r = "", i = 4) {
		this.sync(t);
		let a = this.sizePools(t, i), o = this.stale, s = t.renderBricks, c = t.steps, l = [
			n.smokeDensity,
			n.shadowDensity,
			n.fireIntensity,
			n.flameOpacity,
			n.temperature,
			...n.fireColor,
			...n.smokeColor,
			n.sootGlow,
			r
		].join(","), u = c !== this.lastStep, d = o || a, f = u || d, p = u || o, m = this.occupancyStep !== c || d, h = c < this.lastLightStep || c - this.lastLightStep >= 2, g = u && h || d || l !== this.lastSettings, _ = u && !g;
		if (!s.boxes.length || !f && !p && !m && !g && !_) return !1;
		let v = t.smoke !== t.field, y = this.groups.get(t.field);
		y || (y = /* @__PURE__ */ new Map(), this.groups.set(t.field, y));
		let b = y.get(t.smoke);
		if (!b) {
			let e = {
				0: { buffer: this.uniform },
				1: t.field.createView(),
				2: this.sampler,
				3: this.light.createView(),
				4: this.occupancy.createView(),
				5: this.pages.createView(),
				6: { buffer: s.zeroed },
				7: this.fields.createView(),
				8: t.smoke.createView(),
				9: this.pages.createView(),
				10: this.boxes.createView(),
				11: this.blackbodyTexture.createView(),
				12: { buffer: s.pages },
				13: { buffer: this.tiles },
				14: { buffer: s.active },
				17: this.smoke.createView()
			};
			b = Object.fromEntries(Object.entries(Tn).filter(([e]) => e !== (v ? "smoothSmoke" : "smoothCoarseSmoke")).map(([t, n]) => [t, this.device.createBindGroup({
				label: t,
				layout: this.pipelines[t].getBindGroupLayout(0),
				entries: n.map((n) => ({
					binding: n,
					resource: n === 1 && !t.startsWith("smooth") ? this.fields.createView() : n === 8 && !t.startsWith("smooth") ? this.smoke.createView() : e[n]
				}))
			})])), y.set(t.smoke, b);
		}
		let x = A(this.device, e, { label: "Volume lighting and occupancy" }, "lighting"), S = (e) => {
			x.setPipeline(this.pipelines[e]), x.setBindGroup(0, b[e]);
		};
		if (p) {
			S("exportPages");
			let e = Math.ceil(s.pages.size / 4 / 64);
			x.dispatchWorkgroups(Math.min(e, jn), Math.ceil(e / jn));
		}
		return f && (S(v ? "smoothCoarseSmoke" : "smoothSmoke"), x.dispatchWorkgroupsIndirect(s.dispatch, v ? s.smokeOffset : s.fieldOffset)), m && (S("buildOccupancy"), x.dispatchWorkgroupsIndirect(s.dispatch, s.activeOffset), this.occupancyStep = c), g ? (S("buildLighting"), x.dispatchWorkgroupsIndirect(s.dispatch, s.activeOffset), this.lastLightStep = c, this.lastSettings = l) : _ && (S("lightFresh"), x.dispatchWorkgroupsIndirect(s.dispatch, s.zeroedOffset)), x.end(), this.lastStep = c, this.stale = !1, !0;
	}
	dispose() {
		this.boxes?.destroy(), this.pages?.destroy(), this.tiles?.destroy(), this.light?.destroy(), this.occupancy?.destroy(), this.groups.clear();
	}
}, Nn = "// Separable field reconstruction. Modes match RenderingOptions.filter order.\r\n// B-splines use paired linear samples (Sigg/Hadwiger, GPU Gems 2 ch.20).\r\n// `position` is in field cells; `fields` is a pool of `1 << shift`-cell bricks, sampled\r\n// within `box` (volume-bricks.wgsl).\r\nfn fireProReconstruct(\r\n  fields: texture_3d<f32>,\r\n  linearSampler: sampler,\r\n  pages: texture_2d<f32>,\r\n  box: FireProBox,\r\n  shift: u32,\r\n  position: vec3f,\r\n  mode: f32\r\n) -> vec4f {\r\n  if mode < .5 {\r\n    return fireProField(fields, linearSampler, pages, box, shift, position);\r\n  }\r\n  let grid = position - .5;\r\n  let base = floor(grid);\r\n  let q = fract(grid);\r\n  var positions: array<vec3f, 2>;\r\n  var weights: array<vec3f, 2>;\r\n  if mode < 1.5 {\r\n    let center = floor(grid + .5);\r\n    let delta = grid - center;\r\n    let w0 = .5 * (.5 - delta) * (.5 - delta);\r\n    let w1 = .75 - delta * delta;\r\n    let w2 = .5 * (.5 + delta) * (.5 + delta);\r\n    weights[0] = w0 + w1;\r\n    weights[1] = w2;\r\n    positions[0] = center - .5 + w1 / weights[0];\r\n    positions[1] = center + 1.5;\r\n  } else {\r\n    let inv = 1 - q;\r\n    let w0 = inv * inv * inv / 6;\r\n    let w1 = (3 * q * q * q - 6 * q * q + 4) / 6;\r\n    let w2 = (-3 * q * q * q + 3 * q * q + 3 * q + 1) / 6;\r\n    let w3 = q * q * q / 6;\r\n    weights[0] = w0 + w1;\r\n    weights[1] = w2 + w3;\r\n    positions[0] = base - .5 + w1 / weights[0];\r\n    positions[1] = base + 1.5 + w3 / weights[1];\r\n  }\r\n  var value = vec4f(0);\r\n  // Constant indices let the compiler keep positions/weights in registers.\r\n  // Preserve the original accumulation order and all eight filtered samples.\r\n  value += weights[0].x * weights[0].y * weights[0].z * fireProField(fields,\r\n    linearSampler,\r\n    pages,\r\n    box,\r\n    shift,\r\n    vec3f(positions[0].x, positions[0].y, positions[0].z));\r\n  value += weights[0].x * weights[0].y * weights[1].z * fireProField(fields,\r\n    linearSampler,\r\n    pages,\r\n    box,\r\n    shift,\r\n    vec3f(positions[0].x, positions[0].y, positions[1].z));\r\n  value += weights[0].x * weights[1].y * weights[0].z * fireProField(fields,\r\n    linearSampler,\r\n    pages,\r\n    box,\r\n    shift,\r\n    vec3f(positions[0].x, positions[1].y, positions[0].z));\r\n  value += weights[0].x * weights[1].y * weights[1].z * fireProField(fields,\r\n    linearSampler,\r\n    pages,\r\n    box,\r\n    shift,\r\n    vec3f(positions[0].x, positions[1].y, positions[1].z));\r\n  value += weights[1].x * weights[0].y * weights[0].z * fireProField(fields,\r\n    linearSampler,\r\n    pages,\r\n    box,\r\n    shift,\r\n    vec3f(positions[1].x, positions[0].y, positions[0].z));\r\n  value += weights[1].x * weights[0].y * weights[1].z * fireProField(fields,\r\n    linearSampler,\r\n    pages,\r\n    box,\r\n    shift,\r\n    vec3f(positions[1].x, positions[0].y, positions[1].z));\r\n  value += weights[1].x * weights[1].y * weights[0].z * fireProField(fields,\r\n    linearSampler,\r\n    pages,\r\n    box,\r\n    shift,\r\n    vec3f(positions[1].x, positions[1].y, positions[0].z));\r\n  value += weights[1].x * weights[1].y * weights[1].z * fireProField(fields,\r\n    linearSampler,\r\n    pages,\r\n    box,\r\n    shift,\r\n    vec3f(positions[1].x, positions[1].y, positions[1].z));\r\n  return max(value, vec4f(0));\r\n}\r\n\r\n// Smoke has already been smoothed on its own lattice. Reconstruct fine heat/flame/fuel\r\n// with the authored filter, then sample coarse density once at the camera position.\r\n// Full-resolution smoke is packed into the fine render field and needs no extra fetch.\r\nfn fireProRenderField(\r\n  fields: texture_3d<f32>,\r\n  smoke: texture_3d<f32>,\r\n  linearSampler: sampler,\r\n  pages: texture_2d<f32>,\r\n  box: FireProBox,\r\n  shift: u32,\r\n  position: vec3f,\r\n  mode: f32\r\n) -> vec4f {\r\n  var f = fireProReconstruct(fields, linearSampler, pages, box, shift, position, mode);\r\n  let smokeShift = fireProSmokeShift(fields, smoke, shift);\r\n  if smokeShift < shift {\r\n    let ratio = f32(1u << (shift - smokeShift));\r\n    f.x = fireProField(smoke, linearSampler, pages, box, smokeShift, position / ratio).x;\r\n  }\r\n  return f;\r\n}\r\n", Pn = "// Camera raymarch shared by the full-resolution volume draw and the half-resolution depth\r\n// slices. Rays are in world meters and march the renderer's boxes (volume-bricks.wgsl) in\r\n// order along the ray. `grid` holds the voxel size in meters, log2 of the field cells per\r\n// brick and the number of boxes.\r\n// Samples per voxel along a ray, unless the ray's length in the boxes needs more than\r\n// `raySteps` of them.\r\nconst FIRE_PRO_STEP_VOXELS: f32 = .5;\r\nfn min3(v: vec3f) -> f32 {\r\n  return min(v.x, min(v.y, v.z));\r\n}\r\n\r\n// A pixel's view ray from the near plane.\r\nstruct FireProRay {\r\n  origin: vec3f,\r\n  direction: vec3f\r\n};\r\n\r\nfn fireProRay(inverseViewProjection: mat4x4f, uv: vec2f) -> FireProRay {\r\n  let clip = uv * vec2f(2, -2) + vec2f(-1, 1);\r\n  let nearH = inverseViewProjection * vec4f(clip, 0, 1);\r\n  let farH = inverseViewProjection * vec4f(clip, .99999, 1);\r\n  let ro = nearH.xyz / nearH.w;\r\n  return FireProRay(ro, normalize(farH.xyz / farH.w - ro));\r\n}\r\n\r\n// Where the ray enters and leaves a box of bricks `brickSize` meters wide, from t = 0. The\r\n// exit comes before the entry when the ray misses.\r\nfn fireProHit(ray: FireProRay, box: FireProBox, brickSize: f32) -> vec2f {\r\n  let safeRay = select(vec3f(.000001), ray.direction, abs(ray.direction) > vec3f(.000001));\r\n  let a = (vec3f(box.origin) * brickSize - ray.origin) / safeRay;\r\n  let b = (vec3f(box.origin + box.size) * brickSize - ray.origin) / safeRay;\r\n  let lo = min(a, b);\r\n  let hi = max(a, b);\r\n  return vec2f(max(0.0, max(lo.x, max(lo.y, lo.z))), min3(hi));\r\n}\r\n\r\n// The ray's first entry into a box, its last exit, and its length inside every box. The\r\n// entry follows the exit when it misses them all.\r\nfn fireProSpan(ray: FireProRay, boxes: texture_2d<f32>, count: u32, brickSize: f32) -> vec3f {\r\n  var span = vec3f(1e30, 0, 0);\r\n  for (var i = 0u; i < count; i++) {\r\n    let hit = fireProHit(ray, fireProBox(boxes, i), brickSize);\r\n    if hit.y > hit.x {\r\n      span = vec3f(min(span.x, hit.x), max(span.y, hit.y), span.z + hit.y - hit.x);\r\n    }\r\n  }\r\n  return span;\r\n}\r\n\r\n// The box the ray is in at `t`, or the next one it enters: its entry, exit and index, or\r\n// index -1. Boxes never overlap, so of the boxes the ray has not left yet, the one it\r\n// enters first is the one.\r\nfn fireProNext(\r\n  ray: FireProRay,\r\n  boxes: texture_2d<f32>,\r\n  count: u32,\r\n  brickSize: f32,\r\n  t: f32\r\n) -> vec3f {\r\n  var next = vec3f(1e30, 0, -1);\r\n  for (var i = 0u; i < count; i++) {\r\n    let hit = fireProHit(ray, fireProBox(boxes, i), brickSize);\r\n    if hit.y > hit.x && hit.y > t && hit.x < next.x {\r\n      next = vec3f(hit, f32(i));\r\n    }\r\n  }\r\n  return next;\r\n}\r\n\r\n// The step length of a ray `length` meters long inside the boxes.\r\nfn fireProStep(grid: vec4f, length: f32, raySteps: f32) -> f32 {\r\n  return max(grid.x * FIRE_PRO_STEP_VOXELS, length / raySteps);\r\n}\r\n\r\n// Distance to the opaque scene along the ray, or `exit` when the depth is empty.\r\nfn fireProSceneDistance(\r\n  inverseViewProjection: mat4x4f,\r\n  uv: vec2f,\r\n  ray: FireProRay,\r\n  exit: f32,\r\n  sceneDepth: f32\r\n) -> f32 {\r\n  if sceneDepth >= .999999 {\r\n    return exit;\r\n  }\r\n  let clip = uv * vec2f(2, -2) + vec2f(-1, 1);\r\n  let hit = inverseViewProjection * vec4f(clip, sceneDepth, 1);\r\n  return min(exit, dot(hit.xyz / hit.w - ray.origin, ray.direction));\r\n}\r\n\r\n// Per-pixel noise in [0, 1) that offsets each sample inside its interval.\r\nfn fireProJitter(pixel: vec2u, time: f32) -> f32 {\r\n  var seed = vec3u(pixel, u32(time * 60.0)) * 1664525u + 1013904223u;\r\n  seed.x += seed.y * seed.z;\r\n  seed.y += seed.z * seed.x;\r\n  seed.z += seed.x * seed.y;\r\n  seed ^= seed >> vec3u(16u);\r\n  seed.x += seed.y * seed.z;\r\n  return f32(seed.x >> 8u) / 16777216.0;\r\n}\r\n\r\n// Source radiance (scattering + emission) and extinction of one visible sample at `cell`,\r\n// in field cells of `1 << shift`-cell bricks.\r\nfn fireProShade(\r\n  f: vec4f,\r\n  cell: vec3f,\r\n  direct: vec3f,\r\n  lighting: texture_3d<f32>,\r\n  linearSampler: sampler,\r\n  pages: texture_2d<f32>,\r\n  box: FireProBox,\r\n  lightShift: u32,\r\n  lightRatio: f32,\r\n  lut: texture_2d<f32>,\r\n  optical: vec4f,\r\n  smoke: vec4f,\r\n  fire: vec4f,\r\n  sootGlow: f32,\r\n  ambientLight: vec4f\r\n) -> vec4f {\r\n  let glow = fireProEmission(f,\r\n    vec4f(smoke.xyz, sootGlow),\r\n    fire,\r\n    optical,\r\n    smoke.w,\r\n    lut,\r\n    linearSampler);\r\n  let density = max(0.0, f.x) * optical.x;\r\n  var scattering = vec3f(0);\r\n  if density > 0.0 {\r\n    let incident = fireProLight(lighting, linearSampler, pages, box, lightShift, cell / lightRatio);\r\n    scattering = smoke.xyz * (ambientLight.xyz + direct * incident.w + incident.rgb * .65) * density;\r\n  }\r\n  return vec4f(scattering + glow, fireProExtinction(f, optical, smoke.w));\r\n}\r\n\r\n// The sun term's sample-independent factors, applied once per ray.\r\nfn fireProDirect(direction: vec3f, optical: vec4f, light: vec4f, sceneLight: vec4f) -> vec3f {\r\n  let g = optical.w;\r\n  let mu = dot(direction, normalize(light.xyz));\r\n  let phase = (1 - g * g) / pow(max(.05, 1 + g * g - 2 * g * mu), 1.5);\r\n  return sceneLight.xyz * light.w * (.35 + phase * .3);\r\n}\r\n\r\n// Radiance and transmittance accumulated from the ray start up to `t`.\r\nstruct FireProMarch {\r\n  t: f32,\r\n  transmittance: f32,\r\n  radiance: vec3f\r\n};\r\n\r\n// Where a march stands: the box it is in, and that box's exit.\r\nstruct FireProCursor {\r\n  box: FireProBox,\r\n  exit: f32\r\n};\r\n\r\n// The cursor at `t`: the box holding it, or else the next box and its entry in `t`.\r\n// False past the last box.\r\nfn fireProEnter(\r\n  cursor: ptr<function, FireProCursor>,\r\n  t: ptr<function, f32>,\r\n  ray: FireProRay,\r\n  boxes: texture_2d<f32>,\r\n  grid: vec4f\r\n) -> bool {\r\n  let next = fireProNext(ray, boxes, u32(grid.z), grid.x * exp2(grid.y), *t);\r\n  if next.z < 0.0 {\r\n    return false;\r\n  }\r\n  *cursor = FireProCursor(fireProBox(boxes, u32(next.z)), next.y);\r\n  *t = max(*t, next.x);\r\n  return true;\r\n}\r\n\r\n// Integrate [state.t, end) through the boxes. Samples sit on a lattice of `stepSize` from\r\n// where the march enters each box, jittered inside each interval; steps end at the box's\r\n// exit. Jitter never moves the integration bounds: moving the start drops energy and can\r\n// erase thin depth-clipped slices.\r\nfn fireProMarch(\r\n  state: ptr<function, FireProMarch>,\r\n  end: f32,\r\n  ray: FireProRay,\r\n  stepSize: f32,\r\n  jitter: f32,\r\n  fields: texture_3d<f32>,\r\n  smokeField: texture_3d<f32>,\r\n  pages: texture_2d<f32>,\r\n  boxes: texture_2d<f32>,\r\n  grid: vec4f,\r\n  reconstructionFilter: f32,\r\n  linearSampler: sampler,\r\n  lighting: texture_3d<f32>,\r\n  occupancy: texture_3d<f32>,\r\n  lut: texture_2d<f32>,\r\n  optical: vec4f,\r\n  light: vec4f,\r\n  smoke: vec4f,\r\n  fire: vec4f,\r\n  sootGlow: f32,\r\n  sceneLight: vec4f,\r\n  ambientLight: vec4f\r\n) {\r\n  let rd = ray.direction;\r\n  let safeRay = select(vec3f(.000001), rd, abs(rd) > vec3f(.000001));\r\n  let exitSide = select(vec3f(0), vec3f(1), rd > vec3f(0));\r\n  let voxel = grid.x;\r\n  let shift = u32(grid.y);\r\n  let lightShift = fireProPoolShift(textureDimensions(fields).x, textureDimensions(lighting).x, shift);\r\n  let lightRatio = f32(1u << (shift - lightShift));\r\n  let brickSize = voxel * exp2(grid.y);\r\n  let direct = fireProDirect(rd, optical, light, sceneLight);\r\n  var t = (*state).t;\r\n  var transmittance = (*state).transmittance;\r\n  var radiance = (*state).radiance;\r\n  var cursor = FireProCursor(FireProBox(vec3i(0), 0, vec3i(0)), t);\r\n  loop {\r\n    if t >= end || transmittance < .008 {\r\n      break;\r\n    }\r\n    if t >= cursor.exit {\r\n      if !fireProEnter(&cursor, &t, ray, boxes, grid) {\r\n        break;\r\n      }\r\n      continue;\r\n    }\r\n    let ds = min(stepSize, min(end, cursor.exit) - t);\r\n    let p = ray.origin + rd * (t + jitter * ds);\r\n    let cell = p / voxel;\r\n    // A brick without a slot holds nothing. In one with a slot, the sample's 8-cell\r\n    // block says whether it can find anything, and flame.\r\n    let c = vec3i(floor(cell));\r\n    let page = fireProPage(pages, cursor.box, c >> vec3u(shift));\r\n    var size = brickSize;\r\n    var flags = vec2f(0);\r\n    if page >= 0 {\r\n      flags = fireProOccupancy(occupancy, page, shift, c);\r\n      size = voxel * 8.0;\r\n    }\r\n    if flags.y == 0.0 {\r\n      // Skip whole steps past the empty block, keeping the lattice.\r\n      let edge = (floor(p / size) + exitSide) * size;\r\n      let distance = min3((edge - p) / safeRay);\r\n      t = min(t + max(1.0, floor(distance / stepSize) + 1.0) * stepSize, cursor.exit);\r\n      continue;\r\n    }\r\n    // Smoke was smoothed once on its own lattice. Flame keeps the authored filter.\r\n    let f = fireProRenderField(\r\n      fields, smokeField, linearSampler, pages, cursor.box, shift, cell,\r\n      select(0.0, reconstructionFilter, flags.x > 0.0),\r\n    );\r\n    if f.x + fireProGlow(f.z) > .002 {\r\n      let sample = fireProShade(\r\n        f, cell, direct, lighting, linearSampler, pages, cursor.box, lightShift, lightRatio, lut, optical, smoke,\r\n        fire, sootGlow, ambientLight,\r\n      );\r\n      let tau = sample.w * ds;\r\n      var integral = ds * (1 - .5 * tau + tau * tau / 6);\r\n      if tau >= .001 {\r\n        integral = (1 - exp(-tau)) / sample.w;\r\n      }\r\n      radiance += transmittance * sample.rgb * integral;\r\n      transmittance *= 1 - min(1.0, sample.w * integral);\r\n    }\r\n    // A step cut short by `end` stops exactly there, so a later call resumes\r\n    // without a gap.\r\n    t += ds;\r\n  }\r\n  *state = FireProMarch(t, transmittance, radiance);\r\n}\r\n\r\n// Debug views' colors, as linear radiance: a heat map of 0 to 1 (Google's Turbo, fitted by\r\n// polynomials), and the sign of a signed value: blue below zero, red above. Opacity shows\r\n// a signed value's size, so values near zero stay clear.\r\nfn fireProHeatMap(x: f32) -> vec3f {\r\n  let a = vec4f(1, x, x * x, x * x * x);\r\n  let b = a.zw * a.z;\r\n  let srgb = vec3f(\r\n    dot(a,\r\n      vec4f(.13572138, 4.6153926, -42.66032258, 132.13108234)) + dot(b,\r\n      vec2f(-152.94239396, 59.28637943)),\r\n    dot(a,\r\n      vec4f(.09140261, 2.19418839, 4.84296658, -14.18503333)) + dot(b,\r\n      vec2f(4.27729857, 2.82956604)),\r\n    dot(a,\r\n      vec4f(.1066733, 12.64194608, -60.58204836, 110.36276771)) + dot(b,\r\n      vec2f(-89.90310912, 27.34824973)),\r\n  );\r\n  return pow(clamp(srgb, vec3f(0), vec3f(1)), vec3f(2.2));\r\n}\r\n\r\nfn fireProSignMap(x: f32) -> vec3f {\r\n  return pow(select(vec3f(.85, .1, .16), vec3f(.23, .35, .9), x < 0.0), vec3f(2.2));\r\n}\r\n", Fn = "// Half-resolution camera march. Each texel stores the radiance and opacity accumulated\r\n// from the first box entry to (k + 1) / count of the way to the last box exit, so the\r\n// full-resolution volume draw can resume from the last depth in front of the scene.\r\nstruct SliceParams {\r\n  inverseViewProjection: mat4x4f,\r\n  optical: vec4f,\r\n  light: vec4f,\r\n  smoke: vec4f,\r\n  fire: vec4f,\r\n  grid: vec4f, // voxel size, log2 of the field brick size, box count\r\n  sceneLight: vec4f,\r\n  ambientLight: vec4f,\r\n  sampling: vec4f, // ray steps, simulation time, reconstruction filter, soot glow\r\n};\r\n\r\n@group(0) @binding(0) var<uniform> params: SliceParams;\r\n@group(0) @binding(1) var fields: texture_3d<f32>;\r\n@group(0) @binding(2) var linearSampler: sampler;\r\n@group(0) @binding(3) var lighting: texture_3d<f32>;\r\n@group(0) @binding(4) var occupancy: texture_3d<f32>;\r\n@group(0) @binding(5) var lut: texture_2d<f32>;\r\n@group(0) @binding(6) var slices: texture_storage_3d<rgba16float, write>;\r\n@group(0) @binding(7) var pages: texture_2d<f32>;\r\n@group(0) @binding(8) var boxes: texture_2d<f32>;\r\n@group(0) @binding(9) var smokeField: texture_3d<f32>;\r\n// One loop per ray records each depth as the march passes it. Separate marches per\r\n// depth would make every lane wait for the slowest lane at each depth.\r\n@compute @workgroup_size(8, 8)\r\nfn buildSlices(@builtin(global_invocation_id) id: vec3u) {\r\n  let size = textureDimensions(slices);\r\n  if any(id.xy >= size.xy) {\r\n    return;\r\n  }\r\n  let uv = (vec2f(id.xy) + .5) / vec2f(size.xy);\r\n  let ray = fireProRay(params.inverseViewProjection, uv);\r\n  let grid = params.grid;\r\n  let span = fireProSpan(ray, boxes, u32(grid.z), grid.x * exp2(grid.y));\r\n  let count = size.z;\r\n  let spacing = max(span.y - span.x, 0.0) / f32(count);\r\n  let stepSize = fireProStep(grid, span.z, params.sampling.x);\r\n  let jitter = fireProJitter(id.xy, params.sampling.y);\r\n  let rd = ray.direction;\r\n  let safeRay = select(vec3f(.000001), rd, abs(rd) > vec3f(.000001));\r\n  let exitSide = select(vec3f(0), vec3f(1), rd > vec3f(0));\r\n  let voxel = grid.x;\r\n  let shift = u32(grid.y);\r\n  let lightShift = fireProPoolShift(textureDimensions(fields).x, textureDimensions(lighting).x, shift);\r\n  let lightRatio = f32(1u << (shift - lightShift));\r\n  let brickSize = voxel * exp2(grid.y);\r\n  let direct = fireProDirect(rd, params.optical, params.light, params.sceneLight);\r\n  var t = span.x;\r\n  var transmittance = 1.0;\r\n  var radiance = vec3f(0);\r\n  var recorded = 0u;\r\n  var depth = span.x + spacing;\r\n  var cursor = FireProCursor(FireProBox(vec3i(0), 0, vec3i(0)), t);\r\n  loop {\r\n    if recorded >= count || t >= span.y || transmittance < .008 {\r\n      break;\r\n    }\r\n    if t >= cursor.exit {\r\n      if !fireProEnter(&cursor, &t, ray, boxes, grid) {\r\n        break;\r\n      }\r\n    } else {\r\n      // Steps stop at the next recorded depth so each slice is exact, and at the box's\r\n      // exit.\r\n      let ds = min(stepSize, min(depth, cursor.exit) - t);\r\n      let p = ray.origin + rd * (t + jitter * ds);\r\n      let cell = p / voxel;\r\n      let c = vec3i(floor(cell));\r\n      let page = fireProPage(pages, cursor.box, c >> vec3u(shift));\r\n      var size = brickSize;\r\n      var flags = vec2f(0);\r\n      var skip = 0.0;\r\n      if page >= 0 {\r\n        flags = fireProOccupancy(occupancy, page, shift, c);\r\n        size = voxel * 8.0;\r\n      }\r\n      if flags.y == 0.0 {\r\n        let edge = (floor(p / size) + exitSide) * size;\r\n        skip = max(1.0, floor(min3((edge - p) / safeRay) / stepSize) + 1.0) * stepSize;\r\n      }\r\n      if skip > 0.0 {\r\n        t = min(t + skip, cursor.exit);\r\n      } else {\r\n        let f = fireProRenderField(\r\n          fields, smokeField, linearSampler, pages, cursor.box, shift, cell,\r\n          select(0.0, params.sampling.z, flags.x > 0.0),\r\n        );\r\n        if f.x + fireProGlow(f.z) > .002 {\r\n          let sample = fireProShade(\r\n            f, cell, direct, lighting, linearSampler, pages, cursor.box, lightShift, lightRatio, lut,\r\n            params.optical, params.smoke, params.fire, params.sampling.w, params.ambientLight,\r\n          );\r\n          let tau = sample.w * ds;\r\n          var integral = ds * (1 - .5 * tau + tau * tau / 6);\r\n          if tau >= .001 {\r\n            integral = (1 - exp(-tau)) / sample.w;\r\n          }\r\n          radiance += transmittance * sample.rgb * integral;\r\n          transmittance *= 1 - min(1.0, sample.w * integral);\r\n        }\r\n        t += ds;\r\n      }\r\n    }\r\n    // A skip or a jump between boxes can pass several depths; each keeps the current\r\n    // values.\r\n    loop {\r\n      if recorded >= count || t < depth {\r\n        break;\r\n      }\r\n      textureStore(slices, vec3u(id.xy, recorded), vec4f(radiance, 1 - transmittance));\r\n      recorded++;\r\n      depth = span.x + spacing * f32(recorded + 1u);\r\n    }\r\n  }\r\n  // Depths past the exit or an opaque ray hold the final values.\r\n  for (var slice = recorded; slice < count; slice++) {\r\n    textureStore(slices, vec3u(id.xy, slice), vec4f(radiance, 1 - transmittance));\r\n  }\r\n}\r\n", In = 8, Ln = class e {
	device;
	sampler;
	pipeline;
	uniform;
	targets = /* @__PURE__ */ new Map();
	retireBefore = -Infinity;
	cleanupScheduled = !1;
	constructor(e, t) {
		this.device = e, this.sampler = t, this.uniform = e.createBuffer({
			label: "Half-resolution volume parameters",
			size: 192,
			usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
		});
	}
	static async create(t, n) {
		let r = new e(t, n), i = t.createShaderModule({
			label: "Half-resolution volume march",
			code: [
				Y,
				M,
				X,
				Nn,
				Pn,
				Fn
			].join("\n")
		}), a = (await i.getCompilationInfo()).messages.filter((e) => e.type === "error");
		if (a.length) throw Error(a.map((e) => `Slices WGSL ${e.lineNum}: ${e.message}`).join("\n"));
		return r.pipeline = await t.createComputePipelineAsync({
			label: "buildSlices",
			layout: "auto",
			compute: {
				module: i,
				entryPoint: "buildSlices"
			}
		}), r;
	}
	march(e) {
		this.beginFrame(e.frame);
		let t = Math.max(1, Math.ceil(e.width / 2)), n = Math.max(1, Math.ceil(e.height / 2)), r = `${t}x${n}`, i = this.targets.get(r);
		i || (i = {
			texture: this.device.createTexture({
				label: `Volume depth slices ${r}`,
				size: [
					t,
					n,
					In
				],
				dimension: "3d",
				format: "rgba16float",
				usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING
			}),
			frame: e.frame
		}, this.targets.set(r, i)), i.frame = e.frame;
		let a = i.texture;
		this.device.queue.writeBuffer(this.uniform, 0, e.params);
		let o = this.device.createCommandEncoder({ label: "Half-resolution volume" }), s = A(this.device, o, { label: "Half-resolution volume march" }, "lighting");
		return s.setPipeline(this.pipeline), s.setBindGroup(0, this.device.createBindGroup({
			layout: this.pipeline.getBindGroupLayout(0),
			entries: [
				{
					binding: 0,
					resource: { buffer: this.uniform }
				},
				{
					binding: 1,
					resource: e.fields.createView()
				},
				{
					binding: 2,
					resource: this.sampler
				},
				{
					binding: 3,
					resource: e.lighting.createView()
				},
				{
					binding: 4,
					resource: e.occupancy.createView()
				},
				{
					binding: 5,
					resource: e.lut.createView()
				},
				{
					binding: 6,
					resource: a.createView()
				},
				{
					binding: 7,
					resource: e.pages.createView()
				},
				{
					binding: 8,
					resource: e.boxes.createView()
				},
				{
					binding: 9,
					resource: e.smokeField.createView()
				}
			]
		})), s.dispatchWorkgroups(Math.ceil(t / 8), Math.ceil(n / 8)), s.end(), this.device.queue.submit([o.finish()]), a;
	}
	beginFrame(e, t = !0) {
		this.retireBefore = t ? e - 1 : Infinity, !this.cleanupScheduled && (this.cleanupScheduled = !0, queueMicrotask(() => {
			this.cleanupScheduled = !1;
			for (let [e, t] of this.targets) t.frame < this.retireBefore && (t.texture.destroy(), this.targets.delete(e));
		}));
	}
	*textures() {
		for (let e of this.targets.values()) yield e.texture;
	}
	get memoryBytes() {
		let e = this.uniform.size;
		for (let { texture: t } of this.targets.values()) e += t.width * t.height * t.depthOrArrayLayers * 8;
		return e;
	}
	dispose() {
		for (let { texture: e } of this.targets.values()) e.destroy();
		this.targets.clear(), this.uniform.destroy();
	}
}, Rn = [
	[
		[
			.362,
			442,
			.0624,
			.0374
		],
		[
			1.056,
			599.8,
			.0264,
			.0323
		],
		[
			-.065,
			501.1,
			.049,
			.0382
		]
	],
	[[
		.821,
		568.8,
		.0213,
		.0247
	], [
		.286,
		530.9,
		.0613,
		.0322
	]],
	[[
		1.217,
		437,
		.0845,
		.0278
	], [
		.681,
		459,
		.0385,
		.0725
	]]
], zn = Array.from({ length: 95 }, (e, t) => {
	let n = 360 + t * 5;
	return {
		wavelength: n,
		xyz: Rn.map((e) => e.reduce((e, [t, r, i, a]) => {
			let o = (n - r) * (n < r ? i : a);
			return e + t * Math.exp(-.5 * o * o);
		}, 0))
	};
});
function Bn(e, t) {
	if (!Number.isFinite(e) || e <= 0 || !Number.isFinite(t) || t <= 0) throw Error("Wavelength and temperature must be positive and finite.");
	let n = e * 1e-9, r = 662607015e-42, i = 299792458;
	return 2 * r * i * i / (n ** 5 * Math.expm1(r * i / (n * 1380649e-29 * t)));
}
function Vn(e) {
	let t = [
		0,
		0,
		0
	];
	for (let n of zn) {
		let r = Bn(n.wavelength, e) * 5e-9;
		for (let e = 0; e < 3; e++) t[e] += n.xyz[e] * r;
	}
	return t;
}
function Hn([e, t, n]) {
	return [
		3.2406 * e - 1.5372 * t - .4986 * n,
		-.9689 * e + 1.8758 * t + .0415 * n,
		.0557 * e - .204 * t + 1.057 * n
	].map((e) => Math.max(0, e));
}
var Un = 500, Wn = Math.max(...Hn(Vn(1800)));
function Gn(e) {
	let t = Hn(Vn(e)), n = Math.max(...t);
	return n <= 0 ? [
		0,
		0,
		0,
		-32
	] : [...t.map((e) => e / n), Math.max(-32, Math.log2(n / Wn))];
}
var $;
function Kn() {
	if (!$) {
		$ = /* @__PURE__ */ new Float32Array(2048);
		for (let e = 0; e < 512; e++) $.set(Gn(Un + 9500 * e / 511), e * 4);
	}
	return $;
}
//#endregion
//#region src/engine/BlackbodyLut.ts
function qn(e) {
	let t = Kn(), n = new Uint16Array(t.length);
	for (let e = 0; e < n.length; e++) n[e] = o.toHalfFloat(t[e]);
	let r = e.createTexture({
		label: "Blackbody spectrum (4 KiB)",
		size: [512, 1],
		format: "rgba16float",
		usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST
	});
	return e.queue.writeTexture({ texture: r }, n, { bytesPerRow: 4096 }, [512, 1]), r;
}
//#endregion
//#region src/engine/shaders/scene-lights.wgsl?raw
var Jn = "// Scene lights: every brick that computed adds the light of its flames to the anchor\r\n// nearest it, an emitter or a burning explosion (SceneLights.ts). A workgroup per active\r\n// brick samples its cells on a 4³ lattice, sums their emission, and adds the sums to its\r\n// anchor's totals; the host reads the totals back and places each anchor's light at the\r\n// centroid of its emission. This lights scene surfaces; it is not volumetric GI or\r\n// geometry shadow transport. volume-common.wgsl supplies the uniform, fields, bricks and\r\n// emission.\r\n// The number of anchors, then each anchor's world position.\r\n@group(0) @binding(15) var<storage, read> anchors: array<vec4f>;\r\n// Eight floats an anchor, as bits: the emission's luminance, its luminance-weighted offset\r\n// from the anchor, and its RGB, summed over the samples. Zeroed before each collection.\r\n@group(0) @binding(16) var<storage, read_write> sums: array<atomic<u32>>;\r\nvar<workgroup> nearest: array<vec2f, 64>;\r\nvar<workgroup> positions: array<vec4f, 64>;\r\nvar<workgroup> colors: array<vec4f, 64>;\r\n// Flames rise from their source: height above an anchor counts a quarter, below it in\r\n// full.\r\nfn anchorDistance(p: vec3f, anchor: vec3f) -> f32 {\r\n  let d = p - anchor;\r\n  let rise = select(d.y, d.y * .25, d.y > 0.0);\r\n  return d.x * d.x + d.z * d.z + rise * rise;\r\n}\r\n\r\nfn addFloat(index: u32, value: f32) {\r\n  var old = atomicLoad(&sums[index]);\r\n  loop {\r\n    let sum = bitcast<u32>(bitcast<f32>(old) + value);\r\n    let exchange = atomicCompareExchangeWeak(&sums[index], old, sum);\r\n    if exchange.exchanged {\r\n      break;\r\n    }\r\n    old = exchange.old_value;\r\n  }\r\n}\r\n\r\n@compute @workgroup_size(64)\r\nfn collectLights(@builtin(workgroup_id) group: vec3u,\r\n  @builtin(local_invocation_index) lane: u32) {\r\n  let index = listedBrick(group);\r\n  let count = u32(anchors[0].x);\r\n  // Every lane takes the same branch: the brick is the workgroup's.\r\n  if index >= activeBricks[0] || count == 0u {\r\n    return;\r\n  }\r\n  let id = activeBricks[1u + index];\r\n  let page = brickPages[id];\r\n  if page < 0 {\r\n    return;\r\n  }\r\n  let shift = fieldShift();\r\n  let brick = brickOfId(id, tileBoxes[id >> 6u].xyz);\r\n  let stride = 1u << (shift - 2u);\r\n  let local = vec3u(lane & 3u, (lane >> 2u) & 3u, lane >> 4u) * stride + stride / 2u;\r\n  var f = textureLoad(fields, poolOrigin(page, shift) + vec3i(local), 0);\r\n  let smokeShift = renderSmokeShift();\r\n  let ratio = f32(1u << (shift - smokeShift));\r\n  let smokeTexel = vec3f(poolOrigin(page, smokeShift)) + (vec3f(local) + .5) / ratio;\r\n  f.x = textureSampleLevel(smokeDensity,\r\n    linearSampler,\r\n    smokeTexel / vec3f(textureDimensions(smokeDensity)),\r\n    0).x;\r\n  let rgb = emissionAt(f);\r\n  let luminance = dot(rgb, vec3f(.2126, .7152, .0722));\r\n  // The anchor nearest the brick's center, the lanes taking turns through the anchors;\r\n  // ties go to the first.\r\n  let center = (vec3f(brick) + .5) * brickSize();\r\n  var best = vec2f(1e38, 0);\r\n  for (var i = lane; i < count; i += 64u) {\r\n    let d = anchorDistance(center, anchors[1u + i].xyz);\r\n    if d < best.x {\r\n      best = vec2f(d, f32(i));\r\n    }\r\n  }\r\n  nearest[lane] = best;\r\n  workgroupBarrier();\r\n  for (var reach = 32u; reach > 0u; reach >>= 1u) {\r\n    if lane < reach {\r\n      let other = nearest[lane + reach];\r\n      let mine = nearest[lane];\r\n      if other.x < mine.x || (other.x == mine.x && other.y < mine.y) {\r\n        nearest[lane] = other;\r\n      }\r\n    }\r\n    workgroupBarrier();\r\n  }\r\n  let anchor = u32(nearest[0].y);\r\n  let p = (vec3f(brick * (1 << shift) + vec3i(local)) + .5) * u.grid.x;\r\n  positions[lane] = vec4f(luminance, (p - anchors[1u + anchor].xyz) * luminance);\r\n  colors[lane] = vec4f(rgb, 0);\r\n  workgroupBarrier();\r\n  for (var reach = 32u; reach > 0u; reach >>= 1u) {\r\n    if lane < reach {\r\n      positions[lane] += positions[lane + reach];\r\n      colors[lane] += colors[lane + reach];\r\n    }\r\n    workgroupBarrier();\r\n  }\r\n  // Seven lanes add a total each.\r\n  if lane < 7u {\r\n    var totals = array<f32, 7>(\r\n      positions[0].x, positions[0].y, positions[0].z, positions[0].w,\r\n      colors[0].x, colors[0].y, colors[0].z,\r\n    );\r\n    addFloat(anchor * 8u + lane, totals[lane]);\r\n  }\r\n}\r\n", Yn = 8, Xn = .01, Zn = 4, Qn = 10, $n = .01, er = class e {
	device;
	parent;
	renderer;
	measured = /* @__PURE__ */ new Map();
	fixed = [];
	pipeline;
	anchors;
	sums;
	readback;
	pending = !1;
	deferred;
	disposed = !1;
	generation = 0;
	viewer = new w();
	constructor(e, t, n) {
		this.device = e, this.parent = t, this.renderer = n;
	}
	static async create(t, n, r) {
		let i = new e(t, n, r);
		return i.pipeline = await An(t, t.createShaderModule({
			label: "Scene lights",
			code: [
				Y,
				M,
				X,
				j,
				Cn,
				Jn
			].join("\n")
		}), "collectLights", En.collectLights), i;
	}
	get clustered() {
		return this.renderer.lighting instanceof ue;
	}
	get memoryBytes() {
		return (this.anchors?.size ?? 0) + (this.sums?.size ?? 0) + (this.readback?.size ?? 0);
	}
	finished(e) {
		let t = this.measured.get(e);
		return !!(t?.transient && t.readings >= Qn && t.intensity <= t.peak * $n);
	}
	sample(e) {
		if (this.disposed) return;
		if (this.pending) {
			this.deferred = e;
			return;
		}
		let { simulation: t, lighting: n, anchors: r } = e, i = t.renderBricks;
		if (!r.length || !i.boxes.length) {
			this.apply(e, new Float32Array(r.length * Yn));
			return;
		}
		n.sync(t);
		let a = this.device, o = r.length * Yn * 4, s = (r.length + 1) * 16;
		(!this.anchors || this.anchors.size < s) && (this.anchors?.destroy(), this.anchors = a.createBuffer({
			label: "Scene light anchors",
			size: s * 2,
			usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
		})), (!this.sums || this.sums.size < o) && (this.sums?.destroy(), this.readback?.destroy(), this.sums = a.createBuffer({
			label: "Scene light totals",
			size: o * 2,
			usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST
		}), this.readback = a.createBuffer({
			label: "Scene light readback",
			size: o * 2,
			usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
		}));
		let c = new Float32Array(s / 4);
		c[0] = r.length, r.forEach((e, t) => c.set(e.position, (t + 1) * 4)), a.queue.writeBuffer(this.anchors, 0, c);
		let l = {
			0: { buffer: e.params },
			1: t.field.createView(),
			8: t.smoke.createView(),
			2: e.sampler,
			11: e.lut.createView(),
			12: { buffer: i.pages },
			13: { buffer: n.tiles },
			14: { buffer: i.active },
			15: { buffer: this.anchors },
			16: { buffer: this.sums }
		}, u = a.createBindGroup({
			label: "Scene lights",
			layout: this.pipeline.getBindGroupLayout(0),
			entries: En.collectLights.map((e) => ({
				binding: e,
				resource: l[e]
			}))
		}), d = a.createCommandEncoder({ label: "Collect scene light" });
		d.clearBuffer(this.sums, 0, o);
		let f = A(a, d, { label: "Scene lights" }, "lighting");
		f.setPipeline(this.pipeline), f.setBindGroup(0, u), f.dispatchWorkgroupsIndirect(i.dispatch, i.activeOffset), f.end();
		let p = this.readback;
		d.copyBufferToBuffer(this.sums, 0, p, 0, o), a.queue.submit([d.finish()]), this.pending = !0;
		let m = this.generation;
		p.mapAsync(GPUMapMode.READ, 0, o).then(() => {
			let t = new Float32Array(p.getMappedRange(0, o).slice(0));
			p.unmap(), !this.disposed && m === this.generation && this.apply(e, t);
		}).catch(() => {
			this.disposed || this.reset();
		}).finally(() => {
			this.pending = !1;
			let e = this.deferred;
			this.deferred = void 0, e && !this.disposed && this.sample(e);
		});
	}
	apply(e, t) {
		let { anchors: n, intensity: r } = e, a = e.simulation.brickCells / 4 * e.voxelSize, o = /* @__PURE__ */ new Set();
		n.forEach((e, n) => {
			o.add(e.id);
			let [s, c, l, u, d, f, p] = t.subarray(n * Yn, n * Yn + 7), m = this.measured.get(e.id);
			m || (m = {
				position: new w(),
				color: new i(),
				intensity: 0,
				transient: e.transient,
				peak: 0,
				readings: 0
			}, this.measured.set(e.id, m));
			let h = Math.max(0, s) * a ** 3;
			m.position.set(...e.position), s > 0 && m.position.add(new w(c, l, u).divideScalar(s));
			let g = Math.max(d, f, p, 1e-8);
			m.color.setRGB(d / g, f / g, p / g), m.intensity = Math.min(400, h * 2 * r), m.peak = Math.max(m.peak, m.intensity), m.readings++;
		});
		for (let [e, t] of this.measured) o.has(e) || (this.release(t), this.measured.delete(e));
		this.place();
	}
	place() {
		let e = [...this.measured.values()].filter((e) => e.intensity > 0);
		if (this.clustered) {
			for (let e of this.fixed.splice(0)) this.remove(e);
			for (let e of this.measured.values()) {
				if (e.intensity <= 0) {
					this.release(e);
					continue;
				}
				e.light ??= this.add(), this.copy(e, e.light);
			}
			return;
		}
		for (let e of this.measured.values()) this.release(e);
		for (; this.fixed.length < Zn;) this.fixed.push(this.add());
		let t = e.map((e) => ({
			measured: e,
			light: e.intensity / Math.max(1e-6, e.position.distanceToSquared(this.viewer))
		})).sort((e, t) => t.light - e.light);
		this.fixed.forEach((e, n) => {
			let r = t[n];
			r ? this.copy(r.measured, e) : e.intensity = 0;
		});
	}
	copy(e, t) {
		t.position.copy(e.position), t.color.copy(e.color), t.intensity = e.intensity, t.distance = Math.sqrt(e.intensity / Xn);
	}
	add() {
		let e = new x(16777215, 0);
		return e.name = "Fire Pro flame light", e.castShadow = !1, e.userData.fireProOwnedLight = !0, this.parent.add(e), e;
	}
	remove(e) {
		e.removeFromParent(), e.dispose();
	}
	release(e) {
		e.light &&= (this.remove(e.light), void 0);
	}
	reset() {
		this.generation++, this.deferred = void 0;
		for (let e of this.measured.values()) this.release(e);
		this.measured.clear();
		for (let e of this.fixed) e.intensity = 0;
	}
	dispose() {
		if (!this.disposed) {
			this.reset(), this.disposed = !0;
			for (let e of this.fixed.splice(0)) this.remove(e);
			this.anchors?.destroy(), this.sums?.destroy(), this.readback?.destroy();
		}
	}
}, tr = "// Native function used by a Three.js NodeMaterial. TSL supplies resource bindings\r\n// and fragment IO; the matrix maps viewport clip coordinates into world space.\r\n// TSL reads the parameters up to the first closing parenthesis: keep them out of the\r\n// parameter comments.\r\n// volume-march.wgsl supplies the ray setup and the camera march.\r\nfn fireProSceneVolume(\r\n  fields: texture_3d<f32>,\r\n  smokeField: texture_3d<f32>,\r\n  smokeDivisor: f32,\r\n  velocityDivisor: f32,\r\n  pages: texture_2d<f32>,\r\n  boxes: texture_2d<f32>,\r\n  grid: vec4f, // voxel size, log2 of the field brick size, box count\r\n  reconstructionFilter: f32,\r\n  velocityField: texture_3d<f32>,\r\n  solverField: texture_3d<f32>,\r\n  linearSampler: sampler,\r\n  lighting: texture_3d<f32>,\r\n  occupancy: texture_3d<f32>,\r\n  lut: texture_2d<f32>,\r\n  slices: texture_3d<f32>,\r\n  halfResolution: f32,\r\n  inverseViewProjection: mat4x4f,\r\n  optical: vec4f,\r\n  light: vec4f,\r\n  smoke: vec4f,\r\n  fire: vec4f,\r\n  sootGlow: f32,\r\n  sampling: vec2f,\r\n  viewport: vec2f,\r\n  sceneDepth: f32,\r\n  uv: vec2f,\r\n  sceneLight: vec4f,\r\n  ambientLight: vec4f,\r\n  displayField: f32,\r\n  debugScale: vec2f\r\n) -> vec4f {\r\n  let ray = fireProRay(inverseViewProjection, uv);\r\n  let span = fireProSpan(ray, boxes, u32(grid.z), grid.x * exp2(grid.y));\r\n  if span.x >= span.y {\r\n    return vec4f(0);\r\n  }\r\n  let end = fireProSceneDistance(inverseViewProjection, uv, ray, span.y, sceneDepth);\r\n  if end <= span.x {\r\n    return vec4f(0);\r\n  }\r\n  let stepSize = fireProStep(grid, span.z, sampling.x);\r\n  let jitter = fireProJitter(vec2u(uv * viewport), sampling.y);\r\n  if displayField > .5 {\r\n    let shift = u32(grid.y);\r\n    var t = span.x;\r\n    var transmittance = 1.0;\r\n    var radiance = vec3f(0);\r\n    var cursor = FireProCursor(FireProBox(vec3i(0), 0, vec3i(0)), t);\r\n    loop {\r\n      if t >= end || transmittance < .008 {\r\n        break;\r\n      }\r\n      if t >= cursor.exit {\r\n        if !fireProEnter(&cursor, &t, ray, boxes, grid) {\r\n          break;\r\n        }\r\n        continue;\r\n      }\r\n      let ds = min(stepSize, min(end, cursor.exit) - t);\r\n      let cell = (ray.origin + ray.direction * (t + jitter * ds)) / grid.x;\r\n      // Velocity spacing and brick footprint are independent.\r\n      let velocityShift = shift - u32(log2(velocityDivisor));\r\n      let velocityCell = cell / velocityDivisor;\r\n      let spacing = grid.x * velocityDivisor;\r\n      var scalar = 0.0;\r\n      if displayField > 3.5 && displayField < 4.5 {\r\n        scalar = length(\r\n          fireProField(velocityField, linearSampler, pages, cursor.box, velocityShift, velocityCell).xyz,\r\n        );\r\n      } else if displayField > 6.5 && displayField < 7.5 {\r\n        // Vorticity: the magnitude of the velocity's curl, by central differences over a cell.\r\n        var d: array<vec3f, 3>;\r\n        for (var axis = 0; axis < 3; axis++) {\r\n          var offset = vec3f(0);\r\n          offset[axis] = 1.0;\r\n          let ahead = fireProField(\r\n            velocityField, linearSampler, pages, cursor.box, velocityShift, velocityCell + offset,\r\n          ).xyz;\r\n          let behind = fireProField(\r\n            velocityField, linearSampler, pages, cursor.box, velocityShift, velocityCell - offset,\r\n          ).xyz;\r\n          d[axis] = (ahead - behind) / (2.0 * spacing);\r\n        }\r\n        scalar = length(vec3f(d[1].z - d[2].y, d[2].x - d[0].z, d[0].y - d[1].x));\r\n      } else if displayField > 7.5 && displayField < 8.5 {\r\n        // The flames' target divergence, on the field grid.\r\n        scalar = fireProField(solverField, linearSampler, pages, cursor.box, shift, cell).x;\r\n      } else if displayField > 8.5 {\r\n        // The solver's pressure, a velocity times a cell, and the divergence it solved for,\r\n        // 1/s times a cell squared, on the velocity grid.\r\n        let raw = fireProSolverField(solverField,\r\n          linearSampler,\r\n          pages,\r\n          cursor.box,\r\n          shift,\r\n          velocityShift,\r\n          velocityCell);\r\n        scalar = select(raw / (spacing * spacing), raw / spacing, displayField < 9.5);\r\n      } else {\r\n        let f = fireProReconstruct(\r\n          fields, linearSampler, pages, cursor.box, shift, cell, reconstructionFilter,\r\n        );\r\n        if displayField < 1.5 {\r\n          scalar = f.z;\r\n        } else if displayField < 2.5 {\r\n          scalar = f.y;\r\n        } else if displayField < 3.5 {\r\n          scalar = fireProField(smokeField,\r\n            linearSampler,\r\n            pages,\r\n            cursor.box,\r\n            shift - u32(log2(smokeDivisor)),\r\n            cell / smokeDivisor).x;\r\n        } else if displayField < 5.5 {\r\n          scalar = fireProGlow(f.z);\r\n        } else {\r\n          scalar = f.w;\r\n        }\r\n      }\r\n      // A heat map of 0 to debugScale.x, or when debugScale.y is 1 the sign of a value from\r\n      // -debugScale.x to debugScale.x. Opacity grows with the magnitude: a full-scale voxel\r\n      // blocks a fifth of the light.\r\n      let level = scalar / debugScale.x;\r\n      var color: vec3f;\r\n      var amount: f32;\r\n      if debugScale.y > .5 {\r\n        amount = min(abs(level), 1.0);\r\n        color = fireProSignMap(level);\r\n      } else {\r\n        amount = clamp(level, 0.0, 1.0);\r\n        color = fireProHeatMap(amount);\r\n      }\r\n      let alpha = 1 - exp(-amount * ds / grid.x * .2);\r\n      radiance += transmittance * color * alpha;\r\n      transmittance *= 1 - alpha;\r\n      t += ds;\r\n    }\r\n    return vec4f(radiance, 1 - transmittance);\r\n  }\r\n  var state = FireProMarch(span.x, 1.0, vec3f(0));\r\n  if halfResolution > .5 {\r\n    // The half-resolution pass stored the march up to evenly spaced depths from the first\r\n    // box entry to the last exit. Resume from the last one in front of the scene and\r\n    // march the rest at full resolution, so opaque geometry inside the volume still clips\r\n    // exactly.\r\n    let count = f32(textureDimensions(slices).z);\r\n    let slice = floor((end - span.x) / (span.y - span.x) * count);\r\n    if slice >= 1.0 {\r\n      let stored = textureSampleLevel(\r\n        slices, linearSampler, vec3f(uv, (min(slice, count) - .5) / count), 0,\r\n      );\r\n      let t = span.x + (span.y - span.x) * min(slice, count) / count;\r\n      state = FireProMarch(t, 1.0 - stored.a, stored.rgb);\r\n    }\r\n  }\r\n  fireProMarch(\r\n    &state, end, ray, stepSize, jitter, fields, smokeField, pages, boxes, grid, reconstructionFilter,\r\n    linearSampler, lighting, occupancy, lut, optical, light, smoke, fire, sootGlow, sceneLight,\r\n    ambientLight,\r\n  );\r\n  return vec4f(state.radiance, 1 - state.transmittance);\r\n}\r\n", nr = k(Y), rr = le(tr.slice(tr.indexOf("fn fireProSceneVolume")), [
	nr,
	k(M),
	k(X),
	k(Nn),
	k(Pn)
]), ir = class n extends h {
	owner;
	simulation;
	options;
	anchors;
	params;
	values = /* @__PURE__ */ new Float32Array(20);
	gpuSampler;
	blackbody;
	lighting;
	slicer;
	emptySlices;
	sliceParams = /* @__PURE__ */ new Float32Array(48);
	uploads;
	sceneLights;
	wrappers = /* @__PURE__ */ new Map();
	field = D(null);
	pages = se(null);
	boxes = se(null);
	smokeField = D(null);
	smokeDivisor = O(1);
	velocityDivisor = O(1);
	velocity = D(null);
	solverField = D(null);
	debugField = "beauty";
	incident = D(null);
	occupancy = D(null);
	slices = D(null);
	halfResolution = O(0);
	grid = O(new T());
	inverseVP = O(new m());
	optical = O(new T());
	light = O(new T());
	smoke = O(new T());
	fire = O(new T());
	sootGlow = O(.25);
	sampling = O(new C());
	viewport = O(new C());
	sceneLight = O(new T());
	ambient = O(new T());
	displayField = O(0);
	debugScale = O(new C(1, 0));
	reconstructionFilter = O(2);
	depth = new s();
	direction = new w();
	disposed = !1;
	lastLightStep = -1;
	previousField;
	previousSmoke;
	fitted = -1;
	constructor(n, r, i, o) {
		let s = new t(1, 1, 1), c = new _();
		Object.assign(c, {
			transparent: !0,
			depthWrite: !1,
			depthTest: !1,
			side: e,
			blending: a,
			blendSrc: y,
			blendDst: b,
			blendSrcAlpha: y,
			blendDstAlpha: b
		}), super(s, c), this.owner = n, this.simulation = r, this.options = i, this.anchors = o, this.name = "Fire Pro volume rendering", this.visible = !1;
		let l = r.device;
		this.params = l.createBuffer({
			label: "Scene volume parameters",
			size: this.values.byteLength,
			usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
		}), this.gpuSampler = l.createSampler({
			minFilter: "linear",
			magFilter: "linear"
		}), this.blackbody = qn(l), this.emptySlices = l.createTexture({
			label: "Empty depth slices",
			size: [
				1,
				1,
				1
			],
			dimension: "3d",
			format: "rgba16float",
			usage: GPUTextureUsage.TEXTURE_BINDING
		}), c.fragmentNode = rr({
			fields: this.field,
			smokeField: this.smokeField,
			smokeDivisor: this.smokeDivisor,
			velocityDivisor: this.velocityDivisor,
			pages: this.pages,
			boxes: this.boxes,
			grid: this.grid,
			reconstructionFilter: this.reconstructionFilter,
			velocityField: this.velocity,
			solverField: this.solverField,
			linearSampler: ae(this.field),
			lighting: this.incident,
			occupancy: this.occupancy,
			lut: se(this.wrap(this.blackbody)),
			slices: this.slices,
			halfResolution: this.halfResolution,
			inverseViewProjection: this.inverseVP,
			optical: this.optical,
			light: this.light,
			smoke: this.smoke,
			fire: this.fire,
			sootGlow: this.sootGlow,
			sampling: this.sampling,
			viewport: this.viewport,
			sceneDepth: ce(oe, null, this.depth),
			uv: oe,
			sceneLight: this.sceneLight,
			ambientLight: this.ambient,
			displayField: this.displayField,
			debugScale: this.debugScale
		}), this.onBeforeRender = (e, t, n) => {
			if (!this.disposed) {
				if (e !== this.owner) throw Error("Render FireSimulation with its initialization renderer.");
				this.prepare(n, t);
			}
		};
	}
	static async create(e, t, r, i, a, o) {
		let s = new n(e, t, i, a);
		try {
			return s.lighting = await Mn.create(t.device, s.params, s.gpuSampler, s.blackbody), s.slicer = await Ln.create(t.device, s.gpuSampler), s.sceneLights = await er.create(t.device, r, e), s.setDebug(o), s.update(), s;
		} catch (e) {
			throw s.dispose(), e;
		}
	}
	fit() {
		if (this.lighting.sync(this.simulation), this.lighting.version === this.fitted) return;
		this.fitted = this.lighting.version;
		let e = this.lighting.boxList;
		if (this.visible = e.length > 0, !e.length) return;
		let t = this.simulation.brickCells * this.simulation.voxelSize, n = [
			0,
			1,
			2
		].map((n) => Math.min(...e.map((e) => e.lo[n])) * t), r = [
			0,
			1,
			2
		].map((n) => (Math.max(...e.map((e) => e.hi[n])) + 1) * t);
		this.position.set(...n.map((e, t) => (e + r[t]) / 2)), this.scale.set(...r.map((e, t) => e - n[t])), this.updateMatrix();
	}
	setDebug(e) {
		if (this.debugField = e, this.displayField.value = an.indexOf(e), e !== "beauty") {
			let { range: t, signed: n } = on[e];
			this.debugScale.value.set(t, Number(n));
		}
	}
	invalidate() {
		this.lighting.invalidate(), this.lastLightStep = -1;
	}
	reset() {
		this.sceneLights?.reset(), this.invalidate();
	}
	wrap(e) {
		let t = this.wrappers.get(e);
		if (!t) {
			let n = e.format === "r32float" || e.format === "rgba32float";
			t = new c(e), Object.assign(t, {
				is3DTexture: e.dimension === "3d",
				image: {
					width: e.width,
					height: e.height,
					depth: e.depthOrArrayLayers
				},
				type: n ? l : u,
				...["r32float", "r16float"].includes(e.format) ? { format: S } : {},
				minFilter: n ? g : p,
				magFilter: n ? g : p,
				generateMipmaps: !1
			}), t.needsUpdate = !0, this.wrappers.set(e, t);
		}
		return t;
	}
	renderSettings() {
		let { flame: e, smoke: t } = this.options();
		return {
			fireIntensity: e.brightness,
			flameOpacity: e.opacity,
			smokeDensity: t.density,
			scattering: t.scattering,
			shadowDensity: t.shadowDensity,
			temperature: e.temperature,
			smokeColor: new i(t.color).toArray(),
			fireColor: new i(e.color).toArray(),
			sootGlow: e.sootGlow
		};
	}
	readSceneLighting(e) {
		this.direction.set(0, 1, 0), this.sceneLight.value.set(0, 0, 0, 0), this.ambient.value.set(0, 0, 0, 0);
		let t = 0;
		e?.traverseVisible((e) => {
			if (!e.userData.fireProOwnedLight) {
				if ("isAmbientLight" in e) {
					let t = e;
					this.ambient.value.x += t.color.r * t.intensity, this.ambient.value.y += t.color.g * t.intensity, this.ambient.value.z += t.color.b * t.intensity;
				}
				if ("isDirectionalLight" in e) {
					let n = e;
					if (n.intensity <= t) return;
					n.updateWorldMatrix(!0, !1), n.target.updateWorldMatrix(!0, !1), this.direction.setFromMatrixPosition(n.matrixWorld).sub(new w().setFromMatrixPosition(n.target.matrixWorld)), this.direction.lengthSq() < 1e-12 && this.direction.set(0, 1, 0), t = n.intensity, this.sceneLight.value.set(n.color.r, n.color.g, n.color.b, 0);
				}
			}
		}), this.light.value.set(this.direction.x, this.direction.y, this.direction.z, t);
	}
	writeParameters(e) {
		let t = this.simulation;
		this.values.set([
			t.voxelSize,
			t.brickShift,
			32,
			e.flameOpacity,
			e.smokeDensity,
			e.fireIntensity,
			e.shadowDensity,
			e.scattering,
			...this.light.value.toArray(),
			...e.smokeColor,
			e.sootGlow,
			...e.fireColor,
			e.temperature
		]), this.uploads ??= new ve(t.device.queue), this.uploads.write(this.params, this.values);
	}
	update() {
		if (this.disposed || !this.sceneLights) return;
		this.slicer.beginFrame(this.owner.info.frame, this.options().rendering.halfResolution), this.fit();
		let e = this.simulation, t = this.options().lighting;
		if (!t.illuminateScene) {
			this.sceneLights.reset(), this.lastLightStep = -1;
			return;
		}
		e.steps !== this.lastLightStep && (this.writeParameters(this.renderSettings()), this.sceneLights.sample({
			simulation: e,
			lighting: this.lighting,
			params: this.params,
			sampler: this.gpuSampler,
			lut: this.blackbody,
			anchors: this.anchors(),
			intensity: t.intensity,
			voxelSize: e.voxelSize
		}), this.lastLightStep = e.steps);
	}
	lightFinished(e) {
		return this.sceneLights?.finished(e) ?? !1;
	}
	get memoryBytes() {
		let e = (e) => e.width * e.height * e.depthOrArrayLayers * 8;
		return this.params.size + e(this.blackbody) + e(this.emptySlices) + (this.lighting?.memoryBytes ?? 0) + (this.slicer?.memoryBytes ?? 0) + (this.sceneLights?.memoryBytes ?? 0);
	}
	prepare(e, t) {
		let n = this.simulation, r = this.renderSettings(), { filter: i, raySteps: a, halfResolution: o, lightingDivisor: s } = this.options().rendering;
		this.slicer.beginFrame(this.owner.info.frame, o), this.reconstructionFilter.value = [
			"trilinear",
			"quadratic",
			"cubic"
		].indexOf(i), this.fit(), this.readSceneLighting(t), this.writeParameters(r);
		let c = n.device.createCommandEncoder({ label: "Prepare volume lighting" }), l = [
			this.light.value.x,
			this.light.value.y,
			this.light.value.z,
			Number(this.light.value.w > 0)
		].join(",");
		this.lighting.encode(c, n, r, l, s) && n.device.queue.submit([c.finish()]);
		let u = this.lighting;
		this.field.value = this.wrap(this.debugField === "beauty" ? u.fields : n.field), this.smokeField.value = this.wrap(this.debugField === "beauty" ? u.smoke : n.smoke), this.smokeDivisor.value = n.smokeDivisor, this.velocityDivisor.value = n.velocityDivisor, this.pages.value = this.wrap(u.pages), this.boxes.value = this.wrap(u.boxes), this.velocity.value = this.wrap(n.velocity);
		let d = this.debugField === "expansion" ? n.expansionRate : n.solverFieldTexture;
		this.solverField.value = this.wrap(d), this.incident.value = this.wrap(u.light), this.occupancy.value = this.wrap(u.occupancy), this.grid.value.set(n.voxelSize, n.brickShift, u.boxList.length, 0), this.optical.value.set(r.smokeDensity, r.fireIntensity, r.shadowDensity, r.scattering), this.smoke.value.set(...r.smokeColor, r.flameOpacity), this.fire.value.set(...r.fireColor, r.temperature), this.sootGlow.value = r.sootGlow, this.sampling.value.set(a, n.time), e && (this.inverseVP.value.copy(e.matrixWorld).multiply(e.projectionMatrixInverse), this.owner.getDrawingBufferSize(this.viewport.value), this.sceneLights?.viewer.setFromMatrixPosition(e.matrixWorld));
		let f = this.emptySlices, p = this.owner.getRenderTarget(), m = p ? new C(p.width, p.height) : this.viewport.value;
		if (o && e && m.x * m.y >= this.viewport.value.x * this.viewport.value.y) {
			let e = this.sliceParams;
			e.set(this.inverseVP.value.elements, 0);
			for (let [t, n] of [
				[16, this.optical.value],
				[20, this.light.value],
				[24, this.smoke.value],
				[28, this.fire.value],
				[32, this.grid.value],
				[36, this.sceneLight.value],
				[40, this.ambient.value]
			]) e.set([
				n.x,
				n.y,
				n.z,
				n.w
			], t);
			e.set([
				a,
				n.time,
				this.reconstructionFilter.value,
				r.sootGlow
			], 44), f = this.slicer.march({
				frame: this.owner.info.frame,
				width: m.x,
				height: m.y,
				params: e,
				fields: u.fields,
				smokeField: u.smoke,
				pages: u.pages,
				boxes: u.boxes,
				lighting: u.light,
				occupancy: u.occupancy,
				lut: this.blackbody
			});
		}
		this.halfResolution.value = Number(f !== this.emptySlices), this.slices.value = this.wrap(f);
		let h = /* @__PURE__ */ new Set([
			n.field,
			n.smoke,
			...this.previousSmoke ? [this.previousSmoke] : [],
			...this.previousField ? [this.previousField] : [],
			n.velocity,
			d,
			this.blackbody,
			u.pages,
			u.boxes,
			u.light,
			u.fields,
			u.smoke,
			u.occupancy,
			this.emptySlices,
			...this.slicer.textures()
		]);
		for (let [e, t] of this.wrappers) h.has(e) || (t.dispose(), this.wrappers.delete(e));
		this.previousField = n.field, this.previousSmoke = n.smoke;
	}
	dispose() {
		if (!this.disposed) {
			this.disposed = !0, this.removeFromParent(), this.geometry.dispose(), this.material.dispose(), this.depth.dispose();
			for (let e of this.wrappers.values()) e.dispose();
			this.wrappers.clear(), this.sceneLights?.dispose(), this.lighting?.dispose(), this.slicer?.dispose(), this.blackbody.destroy(), this.emptySlices.destroy(), this.params.destroy();
		}
	}
}, ar = [
	[[
		0,
		0,
		0
	], [
		1,
		0,
		0
	]],
	[[
		0,
		1,
		0
	], [
		1,
		1,
		0
	]],
	[[
		0,
		0,
		1
	], [
		1,
		0,
		1
	]],
	[[
		0,
		1,
		1
	], [
		1,
		1,
		1
	]],
	[[
		0,
		0,
		0
	], [
		0,
		1,
		0
	]],
	[[
		1,
		0,
		0
	], [
		1,
		1,
		0
	]],
	[[
		0,
		0,
		1
	], [
		0,
		1,
		1
	]],
	[[
		1,
		0,
		1
	], [
		1,
		1,
		1
	]],
	[[
		0,
		0,
		0
	], [
		0,
		0,
		1
	]],
	[[
		1,
		0,
		0
	], [
		1,
		0,
		1
	]],
	[[
		0,
		1,
		0
	], [
		0,
		1,
		1
	]],
	[[
		1,
		1,
		0
	], [
		1,
		1,
		1
	]]
];
function or(e) {
	return e === "pressure" || e === "divergence" ? e : void 0;
}
var sr = class extends v {
	isFireSimulation = !0;
	options;
	host = {
		assertAlive: () => this.assertAlive(),
		assertReady: () => this.assertReady(),
		detach: (e) => this.detach(e),
		queueExplosion: (e, t, n) => this.queueExplosion(e, t, n)
	};
	emitters = /* @__PURE__ */ new Set();
	explosions = /* @__PURE__ */ new Set();
	forces = /* @__PURE__ */ new Set();
	colliders = /* @__PURE__ */ new Set();
	pending = [];
	owner;
	initialization;
	fluid;
	surface;
	bursts = [];
	brickView;
	brickRead = {
		at: -Infinity,
		pending: !1
	};
	debugField = "beauty";
	accumulator = 0;
	droppedTime = 0;
	disposed = !1;
	nextHandle = 1;
	nextEvent = 1;
	constructor(e = {}) {
		super(), this.name = "Fire Simulation", this.options = pn(e);
	}
	assertAlive() {
		if (this.disposed) throw Error("This FireSimulation has been disposed.");
	}
	assertReady() {
		if (this.assertAlive(), !this.fluid || !this.surface) throw Error("Await simulation.initialize(renderer) before updating or triggering effects.");
	}
	initialize(e) {
		return this.assertAlive(), this.owner && this.owner !== e ? Promise.reject(/* @__PURE__ */ Error("FireSimulation is already associated with another renderer.")) : this.initialization ? this.initialization : (this.owner = e, this.initialization = this.initializeResources(e), this.initialization);
	}
	async initializeResources(e) {
		if (e.reversedDepthBuffer || e.logarithmicDepthBuffer) throw Error("FireSimulation requires conventional depth; reversed and logarithmic depth are not supported.");
		if (typeof e.init != "function") throw Error("FireSimulation requires THREE.WebGPURenderer.");
		await e.init(), this.assertAlive();
		let t = e.backend.device;
		if (!t) throw Error("FireSimulation requires a WebGPURenderer running the WebGPU backend.");
		let n, r;
		try {
			n = await tn.create(t, {
				voxelSize: this.options.voxelSize,
				velocityDivisor: this.options.velocityDivisor,
				brickSize: this.options.brickSize,
				smokeDivisor: this.options.smokeDivisor,
				scalarMacCormack: this.options.scalarMacCormack
			}), this.assertAlive(), n.showSolverField(or(this.debugField)), r = await ir.create(e, n, this, () => this.options, () => this.lightAnchors(), this.debugField), this.assertAlive(), this.fluid = n, this.surface = r, this.add(r);
		} catch (e) {
			throw r?.dispose(), n?.dispose(), e;
		}
	}
	addFire(e = {}) {
		return this.addContinuous("fire", e);
	}
	addFlameJet(e = {}) {
		return this.addContinuous("jet", e);
	}
	addSmoke(e = {}) {
		return this.addContinuous("smoke", e);
	}
	addEmitter(e = {}) {
		return this.addContinuous("emitter", e);
	}
	addContinuous(e, t) {
		this.assertAlive();
		let n = new yn(this.host, `emitter-${this.nextHandle}`, t, mn(e), this.options.voxelSize, this.options.seed + this.nextHandle >>> 0);
		return n.object.parent || this.add(n.object), this.emitters.add(n), this.nextHandle++, n;
	}
	addExplosion(e = {}) {
		this.assertAlive();
		let t = new bn(this.host, `explosion-${this.nextHandle}`, e);
		return this.add(t.object), this.explosions.add(t), this.nextHandle++, t;
	}
	addForce(e, t) {
		if (this.assertAlive(), t?.some((e) => !this.emitters.has(e))) throw Error("Force target must be a live emitter owned by this simulation.");
		let n = new xn(this.host, e, t);
		return this.forces.add(n), t?.forEach((e) => e.forces.add(n)), n;
	}
	addCollider(e) {
		this.assertAlive();
		let t = new Sn(this.host, vn(e));
		return this.colliders.add(t), t;
	}
	configure(e) {
		this.assertAlive(), V(e, dn, "simulation.configure");
		let t = {
			...this.options,
			...fn(e, this.options)
		};
		return this.options = t, this.surface?.invalidate(), this.surface?.update(), this;
	}
	getOptions() {
		return this.assertAlive(), K(this.options);
	}
	get stats() {
		this.assertAlive();
		let e = this.fluid, t = this.options.velocityDivisor, n = this.options.brickSize, r = e?.poolSlots ?? It(I(t, F, n), Math.max(1, Math.floor(this.options.grid.maxVoxels / n ** 3))), i = e ? e.memoryBytes + e.meshMemoryBytes + e.forceMemoryBytes : Vt(r, t, 16, this.options.smokeDivisor, this.options.scalarMacCormack, n) + 544, a = (e?.renderBricks.boxes ?? []).reduce((e, t) => e + t.hi.reduce((e, n, r) => e * (n - t.lo[r] + 1), 1), 0);
		return K({
			simulationTime: e?.time ?? 0,
			droppedTime: this.droppedTime,
			gridLimited: !!e?.poolLimited,
			activeVoxels: (e?.activeBrickCount ?? 0) * n ** 3,
			estimatedMemoryBytes: i + (this.surface?.memoryBytes ?? Ht(r, n, a, this.options.rendering.lightingDivisor))
		});
	}
	debug(e) {
		this.assertAlive(), V(e, ["bricks", "field"], "debug");
		let t = e.bricks === void 0 ? this.brickView?.visible ?? !1 : U(e.bricks, "debug.bricks"), i = e.field ?? this.debugField;
		if (!an.includes(i)) throw Error("Unknown debug field.");
		return t && !this.brickView && (this.brickView = new f(new r().setAttribute("position", new n(/* @__PURE__ */ new Float32Array(), 3)), new d({
			color: 6280388,
			transparent: !0,
			opacity: .6
		})), this.brickView.name = "Fire Pro bricks", this.add(this.brickView)), this.brickView && (this.brickView.visible = t), this.brickRead.at = -Infinity, this.debugField = i, this.fluid?.showSolverField(or(i)), this.surface?.setDebug(i), this.refreshBricks(), this;
	}
	refreshBricks() {
		let e = this.brickView, t = performance.now();
		!e?.visible || !this.fluid || this.brickRead.pending || t - this.brickRead.at < 250 || (this.brickRead = {
			at: t,
			pending: !0
		}, this.fluid.readBricks().then((t) => {
			if (this.disposed || e !== this.brickView) return;
			let i = new Float32Array(t.length * 72), a = 0;
			for (let { min: e, max: n } of t) for (let [t, r] of ar) i.set(t.map((t, r) => (t ? n : e)[r]), a), i.set(r.map((t, r) => (t ? n : e)[r]), a + 3), a += 6;
			e.geometry.dispose(), e.geometry = new r().setAttribute("position", new n(i, 3));
		}).catch(() => {}).finally(() => this.brickRead.pending = !1));
	}
	lightAnchors() {
		let e = new w();
		return [...[...this.emitters].map((t) => (t.object.updateWorldMatrix(!0, !1), {
			id: t.id,
			position: e.setFromMatrixPosition(t.object.matrixWorld).toArray(),
			transient: !1
		})), ...this.bursts.map((e) => e.anchor)];
	}
	queueExplosion(e, t, n) {
		this.pending.push({
			owner: e,
			position: [...t],
			options: n,
			id: this.nextEvent++
		});
	}
	detach(e) {
		e instanceof yn ? this.emitters.delete(e) : e instanceof bn ? (this.explosions.delete(e), this.pending = this.pending.filter((t) => t.owner !== e), this.bursts = this.bursts.filter((t) => t.owner !== e)) : e instanceof xn ? this.forces.delete(e) : this.colliders.delete(e);
	}
	update(e) {
		if (this.assertReady(), H(e, "update deltaSeconds", 0, Number.MAX_VALUE), lr(this), this.accumulator += e, this.accumulator + 1e-12 >= .016666666666666666) {
			this.accumulator = Math.max(0, this.accumulator - P);
			let e = Math.floor((this.accumulator + 1e-12) / P) * P;
			this.accumulator = Math.max(0, this.accumulator - e), this.droppedTime += e, this.step();
		}
		let t = this.surface;
		t.update(), this.bursts = this.options.lighting.illuminateScene ? this.bursts.filter((e) => !t.lightFinished(e.anchor.id)) : [], this.refreshBricks();
	}
	step() {
		let e = this.fluid;
		e.cutoff = this.options.grid.cutoff, e.voxelBudget = this.options.grid.maxVoxels, e.ground = this.options.grid.ground;
		let t = [...this.emitters].flatMap((e) => {
			let t = e.source();
			return t ? [t] : [];
		}), n = [...this.forces].flatMap((e) => {
			let t = e.frame();
			return t ? [t] : [];
		}), r = this.options.voxelSize, i = [...this.colliders].map((e) => e.frame([
			r,
			r,
			r
		]));
		for (let e of this.pending) {
			let n = e.options.radius, r = `${e.owner.id}-burst-${e.id}`;
			this.options.lighting.illuminateScene && this.bursts.push({
				owner: e.owner,
				anchor: {
					id: r,
					position: [...e.position],
					transient: !0
				}
			}), t.push({
				id: r,
				shape: "sphere",
				position: [...e.position],
				size: [
					n,
					n,
					n
				],
				flame: e.options.charge.flame,
				heatRate: e.options.charge.heat / P,
				smokeRate: e.options.charge.smoke / P,
				fuelRate: e.options.charge.fuel / P,
				velocity: [
					0,
					0,
					0
				],
				velocityResponse: e.options.outwardSpeed > 0 ? 60 : 0,
				outwardSpeed: e.options.outwardSpeed,
				variation: e.options.variation
			});
		}
		let { flame: a, motion: o } = this.options, s = {
			simulation: {
				buoyancy: o.buoyancy,
				smokeWeight: o.smokeWeight,
				velocityDamping: o.damping,
				cooling: a.cooling,
				dissipation: this.options.smoke.dissipation,
				vorticity: o.vorticity,
				seed: this.options.seed
			},
			combustion: {
				lifespan: a.lifespan,
				smokeRate: a.smokeRate,
				heatRate: a.heatRate,
				expansionRate: a.expansionRate,
				ramps: Se.ramps
			},
			fuel: this.options.fuel,
			sources: t,
			forces: n,
			colliders: i
		};
		e.step(s, P), this.pending = [];
	}
	reset() {
		this.assertReady(), this.fluid.reset(), this.surface.reset(), this.pending = [], this.bursts = [], this.accumulator = 0, this.droppedTime = 0, this.nextEvent = 1;
	}
	dispose() {
		if (!this.disposed) {
			for (let e of this.emitters) e.remove();
			for (let e of this.explosions) e.remove();
			for (let e of this.forces) e.remove();
			for (let e of this.colliders) e.remove();
			this.disposed = !0, this.pending = [], this.surface?.dispose(), this.fluid?.dispose(), this.brickView?.removeFromParent(), this.brickView?.geometry.dispose(), this.brickView?.material.dispose(), this.removeFromParent();
		}
	}
}, cr = new m();
function lr(e) {
	if (e.updateWorldMatrix(!0, !1), !e.matrixWorld.equals(cr)) throw Error("FireSimulation runs in world space. Add it to the scene without moving, rotating or scaling it or its parents.");
}
//#endregion
export { sr as FireSimulation };
