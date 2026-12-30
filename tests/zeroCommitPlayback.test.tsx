import { Profiler, type ProfilerOnRenderCallback, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SUSPENSION_MODELS,
  TRAIL_SCENARIOS,
  getDefaultTuningForPlatform,
} from '../src/data/models';
import {
  LiveSimulationStepper,
  MAX_LIVE_DT_WALL_S,
} from '../src/physics/solvers/liveStepper';
import { runTrailSimulation } from '../src/physics/solvers/quarterBikeSolver';
import { useSimConfigStore } from '../src/store/useSimConfigStore';
import { playbackController } from '../src/telemetry/playbackController';
import type { TelemetrySampleCursor } from '../src/types/contracts';
import { DashboardLayout } from '../src/ui/DashboardLayout';

// ============================================================================
// Lightweight uPlot Mock (hoisted by Vitest before module imports)
// ============================================================================

interface MockScaleRange {
  min: number;
  max: number;
}

interface MockCanvas2DContext {
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  font: string;
  textAlign: string;
  textBaseline: string;
  setTransform: (...args: number[]) => void;
  clearRect: (...args: number[]) => void;
  save: () => void;
  restore: () => void;
  beginPath: () => void;
  moveTo: (x: number, y: number) => void;
  lineTo: (x: number, y: number) => void;
  arc: (...args: unknown[]) => void;
  rect: (...args: number[]) => void;
  clip: () => void;
  fill: () => void;
  stroke: () => void;
  fillRect: (...args: number[]) => void;
  strokeRect: (...args: number[]) => void;
  fillText: (...args: unknown[]) => void;
  setLineDash: (segments: number[]) => void;
  measureText: (text: string) => { width: number };
}

function createStubCanvasContext(): MockCanvas2DContext {
  return {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    font: '10px monospace',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    setTransform: () => {},
    clearRect: () => {},
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arc: () => {},
    rect: () => {},
    clip: () => {},
    fill: () => {},
    stroke: () => {},
    fillRect: () => {},
    strokeRect: () => {},
    fillText: () => {},
    setLineDash: () => {},
    measureText: (text: string) => ({ width: text.length * 6 }),
  };
}

vi.mock('uplot', () => {
  class MockUPlot {
    public static pxRatio = 1;

    public bbox = { left: 46, top: 10, width: 360, height: 140 };
    public scales: Record<string, MockScaleRange>;
    public root: HTMLDivElement;
    public over: HTMLDivElement;
    public ctx: MockCanvas2DContext;
    public data: unknown;

    constructor(
      opts: {
        width?: number;
        height?: number;
        scales?: Record<string, { min?: number; max?: number }>;
      },
      data: unknown,
      targ?: HTMLElement,
    ) {
      this.data = data;
      this.scales = {
        x: {
          min: opts.scales?.x?.min ?? 0,
          max: opts.scales?.x?.max ?? 1,
        },
        y: {
          min: opts.scales?.y?.min ?? 0,
          max: opts.scales?.y?.max ?? 1,
        },
      };
      this.ctx = createStubCanvasContext();
      this.root = document.createElement('div');
      this.over = document.createElement('div');
      this.root.appendChild(this.over);
      if (targ) {
        targ.appendChild(this.root);
      }
    }

    public setData(data: unknown, _resetScales?: boolean): void {
      this.data = data;
    }

    public setSize(size: { width: number; height: number }): void {
      this.bbox = {
        left: 46,
        top: 10,
        width: Math.max(10, size.width - 58),
        height: Math.max(10, size.height - 36),
      };
    }

    public setScale(key: string, limits: { min: number; max: number }): void {
      this.scales[key] = { min: limits.min, max: limits.max };
    }

    public valToPos(val: number, scaleKey: string, toCanvasPixels = false): number {
      const scale = this.scales[scaleKey] ?? { min: 0, max: 1 };
      const span = scale.max - scale.min || 1;
      const frac = (val - scale.min) / span;
      if (scaleKey === 'x') {
        const cssPos = frac * this.bbox.width;
        return toCanvasPixels ? this.bbox.left + cssPos : cssPos;
      }
      const cssPos = (1 - frac) * this.bbox.height;
      return toCanvasPixels ? this.bbox.top + cssPos : cssPos;
    }

    public posToVal(pos: number, scaleKey: string): number {
      const scale = this.scales[scaleKey] ?? { min: 0, max: 1 };
      const span = scale.max - scale.min;
      if (scaleKey === 'x') {
        return scale.min + (pos / (this.bbox.width || 1)) * span;
      }
      return scale.max - (pos / (this.bbox.height || 1)) * span;
    }

    public redraw(_rebuildPaths?: boolean, _recalcAxes?: boolean): void {}

    public batch(fn: () => void): void {
      fn();
    }

    public destroy(): void {
      if (this.root.parentNode) {
        this.root.parentNode.removeChild(this.root);
      }
    }
  }

  return { default: MockUPlot };
});

// ============================================================================
// Minimal In-File DOM Shim for Node Vitest Environment (React 19 createRoot)
// ============================================================================

type ListenerFn = (event: unknown) => void;

function installMinimalDomShim(): () => void {
  const g = globalThis as Record<string, unknown>;
  const savedDescriptors = new Map<string, PropertyDescriptor | undefined>();

  const setGlobal = (key: string, value: unknown): void => {
    if (!savedDescriptors.has(key)) {
      savedDescriptors.set(key, Object.getOwnPropertyDescriptor(g, key));
    }
    Object.defineProperty(g, key, {
      value,
      writable: true,
      configurable: true,
      enumerable: true,
    });
  };

  class ShimEvent {
    public readonly type: string;
    public readonly bubbles: boolean;
    public readonly cancelable: boolean;
    public defaultPrevented = false;
    public target: unknown = null;
    public currentTarget: unknown = null;

    constructor(type: string, init?: { bubbles?: boolean; cancelable?: boolean }) {
      this.type = type;
      this.bubbles = init?.bubbles ?? false;
      this.cancelable = init?.cancelable ?? false;
    }

    public preventDefault(): void {
      this.defaultPrevented = true;
    }

    public stopPropagation(): void {}
    public stopImmediatePropagation(): void {}
  }

  class ShimCustomEvent extends ShimEvent {
    public readonly detail: unknown;

    constructor(
      type: string,
      init?: { bubbles?: boolean; cancelable?: boolean; detail?: unknown },
    ) {
      super(type, init);
      this.detail = init?.detail ?? null;
    }
  }

  class ShimMouseEvent extends ShimEvent {
    public readonly clientX: number;
    public readonly clientY: number;
    public readonly button: number;

    constructor(
      type: string,
      init?: {
        bubbles?: boolean;
        cancelable?: boolean;
        clientX?: number;
        clientY?: number;
        button?: number;
      },
    ) {
      super(type, init);
      this.clientX = init?.clientX ?? 0;
      this.clientY = init?.clientY ?? 0;
      this.button = init?.button ?? 0;
    }
  }

  class ShimPointerEvent extends ShimMouseEvent {
    public readonly pointerId: number;

    constructor(
      type: string,
      init?: {
        bubbles?: boolean;
        cancelable?: boolean;
        clientX?: number;
        clientY?: number;
        button?: number;
        pointerId?: number;
      },
    ) {
      super(type, init);
      this.pointerId = init?.pointerId ?? 1;
    }
  }

  class ShimEventTarget {
    private readonly listeners = new Map<string, Set<ListenerFn>>();

    public addEventListener(type: string, listener: ListenerFn | null): void {
      if (!listener) return;
      let set = this.listeners.get(type);
      if (!set) {
        set = new Set();
        this.listeners.set(type, set);
      }
      set.add(listener);
    }

    public removeEventListener(type: string, listener: ListenerFn | null): void {
      if (!listener) return;
      this.listeners.get(type)?.delete(listener);
    }

    public dispatchEvent(event: ShimEvent): boolean {
      event.target ??= this;
      event.currentTarget = this;
      const set = this.listeners.get(event.type);
      if (set) {
        for (const fn of Array.from(set)) {
          fn(event);
        }
      }
      return !event.defaultPrevented;
    }
  }

  class ShimNode extends ShimEventTarget {
    public static readonly ELEMENT_NODE = 1;
    public static readonly TEXT_NODE = 3;
    public static readonly COMMENT_NODE = 8;
    public static readonly DOCUMENT_NODE = 9;
    public static readonly DOCUMENT_FRAGMENT_NODE = 11;

    public readonly nodeType: number;
    public readonly nodeName: string;
    public ownerDocument: ShimDocument | null = null;
    public parentNode: ShimNode | null = null;
    public readonly childNodes: ShimNode[] = [];
    protected _nodeValue: string | null = null;

    constructor(nodeType: number, nodeName: string, ownerDoc: ShimDocument | null) {
      super();
      this.nodeType = nodeType;
      this.nodeName = nodeName;
      this.ownerDocument = ownerDoc;
    }

    public get parentElement(): ShimElement | null {
      return this.parentNode && this.parentNode.nodeType === 1
        ? (this.parentNode as ShimElement)
        : null;
    }

    public get firstChild(): ShimNode | null {
      return this.childNodes[0] ?? null;
    }

    public get lastChild(): ShimNode | null {
      return this.childNodes[this.childNodes.length - 1] ?? null;
    }

    public get nextSibling(): ShimNode | null {
      if (!this.parentNode) return null;
      const idx = this.parentNode.childNodes.indexOf(this);
      return idx >= 0 ? (this.parentNode.childNodes[idx + 1] ?? null) : null;
    }

    public get previousSibling(): ShimNode | null {
      if (!this.parentNode) return null;
      const idx = this.parentNode.childNodes.indexOf(this);
      return idx > 0 ? (this.parentNode.childNodes[idx - 1] ?? null) : null;
    }

    public get nodeValue(): string | null {
      return this._nodeValue;
    }

    public set nodeValue(val: string | null) {
      this._nodeValue = val === null ? '' : String(val);
    }

    public get data(): string {
      return this._nodeValue ?? '';
    }

    public set data(val: string) {
      this._nodeValue = String(val);
    }

    public get textContent(): string {
      if (this.nodeType === 3 || this.nodeType === 8) {
        return this._nodeValue ?? '';
      }
      return this.childNodes.map((c) => c.textContent).join('');
    }

    public set textContent(val: string) {
      const str = val == null ? '' : String(val);
      if (this.nodeType === 3 || this.nodeType === 8) {
        this._nodeValue = str;
        return;
      }
      for (const child of this.childNodes) {
        child.parentNode = null;
      }
      this.childNodes.length = 0;
      if (str.length > 0 && this.ownerDocument) {
        this.appendChild(this.ownerDocument.createTextNode(str));
      }
    }

    public appendChild<T extends ShimNode>(child: T): T {
      if (child.nodeType === 11) {
        while (child.childNodes.length > 0) {
          this.appendChild(child.childNodes[0]!);
        }
        return child;
      }
      if (child.parentNode) {
        child.parentNode.removeChild(child);
      }
      child.parentNode = this;
      this.childNodes.push(child);
      return child;
    }

    public removeChild<T extends ShimNode>(child: T): T {
      const idx = this.childNodes.indexOf(child);
      if (idx >= 0) {
        this.childNodes.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }

    public insertBefore<T extends ShimNode>(newNode: T, refNode: ShimNode | null): T {
      if (!refNode) {
        return this.appendChild(newNode);
      }
      if (newNode.nodeType === 11) {
        while (newNode.childNodes.length > 0) {
          this.insertBefore(newNode.childNodes[0]!, refNode);
        }
        return newNode;
      }
      if (newNode.parentNode) {
        newNode.parentNode.removeChild(newNode);
      }
      const idx = this.childNodes.indexOf(refNode);
      if (idx < 0) {
        this.childNodes.push(newNode);
      } else {
        this.childNodes.splice(idx, 0, newNode);
      }
      newNode.parentNode = this;
      return newNode;
    }

    public contains(other: ShimNode | null): boolean {
      let cur: ShimNode | null = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }
  }

  class ShimText extends ShimNode {
    constructor(data: string, ownerDoc: ShimDocument) {
      super(3, '#text', ownerDoc);
      this._nodeValue = String(data);
    }
  }

  class ShimComment extends ShimNode {
    constructor(data: string, ownerDoc: ShimDocument) {
      super(8, '#comment', ownerDoc);
      this._nodeValue = String(data);
    }
  }

  class ShimDocumentFragment extends ShimNode {
    constructor(ownerDoc: ShimDocument) {
      super(11, '#document-fragment', ownerDoc);
    }
  }

  function createStyleObject(): Record<string, unknown> {
    const props = new Map<string, string>();
    const base: Record<string, unknown> = {
      cssText: '',
      setProperty: (k: string, v: string) => {
        props.set(k, String(v));
      },
      removeProperty: (k: string) => {
        const prev = props.get(k) ?? '';
        props.delete(k);
        return prev;
      },
      getPropertyValue: (k: string) => props.get(k) ?? '',
    };
    return new Proxy(base, {
      get(target, prop) {
        if (typeof prop === 'string' && !(prop in target)) {
          return props.get(prop) ?? '';
        }
        return target[prop as string];
      },
      set(target, prop, value) {
        if (typeof prop === 'string' && !(prop in target)) {
          props.set(prop, value == null ? '' : String(value));
          return true;
        }
        target[prop as string] = value;
        return true;
      },
    });
  }

  class ShimElement extends ShimNode {
    public readonly tagName: string;
    public readonly namespaceURI: string;
    public readonly style: Record<string, unknown>;
    public readonly attributesMap = new Map<string, string>();
    public clientWidth = 420;
    public clientHeight = 180;
    public offsetWidth = 420;
    public offsetHeight = 180;
    public scrollWidth = 420;
    public scrollHeight = 180;
    public tabIndex = -1;
    public hidden = false;

    constructor(
      tagName: string,
      ownerDoc: ShimDocument,
      namespaceURI = 'http://www.w3.org/1999/xhtml',
    ) {
      const upper = tagName.toUpperCase();
      super(1, upper, ownerDoc);
      this.tagName = upper;
      this.namespaceURI = namespaceURI;
      this.style = createStyleObject();
    }

    public get children(): ShimElement[] {
      return this.childNodes.filter((n): n is ShimElement => n.nodeType === 1);
    }

    public get id(): string {
      return this.attributesMap.get('id') ?? '';
    }

    public set id(val: string) {
      this.attributesMap.set('id', String(val));
    }

    public get className(): string {
      return this.attributesMap.get('class') ?? '';
    }

    public set className(val: string) {
      this.attributesMap.set('class', String(val));
    }

    public get title(): string {
      return this.attributesMap.get('title') ?? '';
    }

    public set title(val: string) {
      this.attributesMap.set('title', String(val));
    }

    public get classList() {
      const getTokens = () =>
        this.className
          .split(/\s+/)
          .map((s) => s.trim())
          .filter(Boolean);
      const setTokens = (tokens: string[]) => {
        this.className = tokens.join(' ');
      };
      return {
        add: (...cls: string[]) => {
          const set = new Set(getTokens());
          for (const c of cls) set.add(c);
          setTokens(Array.from(set));
        },
        remove: (...cls: string[]) => {
          const set = new Set(getTokens());
          for (const c of cls) set.delete(c);
          setTokens(Array.from(set));
        },
        contains: (c: string) => getTokens().includes(c),
        toggle: (c: string, force?: boolean) => {
          const set = new Set(getTokens());
          const shouldAdd = force ?? !set.has(c);
          if (shouldAdd) set.add(c);
          else set.delete(c);
          setTokens(Array.from(set));
          return shouldAdd;
        },
      };
    }

    public get innerHTML(): string {
      return this.textContent;
    }

    public set innerHTML(val: string) {
      this.textContent = val;
    }

    public setAttribute(name: string, value: string): void {
      this.attributesMap.set(name, String(value));
    }

    public getAttribute(name: string): string | null {
      return this.attributesMap.get(name) ?? null;
    }

    public removeAttribute(name: string): void {
      this.attributesMap.delete(name);
    }

    public hasAttribute(name: string): boolean {
      return this.attributesMap.has(name);
    }

    public setAttributeNS(_ns: string | null, name: string, value: string): void {
      this.setAttribute(name, value);
    }

    public removeAttributeNS(_ns: string | null, name: string): void {
      this.removeAttribute(name);
    }

    public getBoundingClientRect() {
      return {
        left: 0,
        top: 0,
        right: this.clientWidth,
        bottom: this.clientHeight,
        width: this.clientWidth,
        height: this.clientHeight,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      };
    }

    public setPointerCapture(_pointerId: number): void {}
    public releasePointerCapture(_pointerId: number): void {}
    public focus(): void {}
    public blur(): void {}
  }

  class ShimHTMLElement extends ShimElement {}

  class ShimSVGElement extends ShimElement {
    constructor(tagName: string, ownerDoc: ShimDocument) {
      super(tagName, ownerDoc, 'http://www.w3.org/2000/svg');
    }
  }

  class ShimHTMLCanvasElement extends ShimHTMLElement {
    public width = 420;
    public height = 180;
    private readonly ctx2d = createStubCanvasContext();

    constructor(ownerDoc: ShimDocument) {
      super('canvas', ownerDoc);
    }

    public getContext(contextId: string): MockCanvas2DContext | null {
      return contextId === '2d' ? this.ctx2d : null;
    }
  }

  class ShimHTMLInputElement extends ShimHTMLElement {
    private _value = '';
    private _checked = false;
    public defaultValue = '';
    public defaultChecked = false;
    public type = 'text';
    public name = '';
    public min = '';
    public max = '';
    public step = '';
    public disabled = false;
    public readOnly = false;
    public required = false;
    public placeholder = '';

    constructor(ownerDoc: ShimDocument) {
      super('input', ownerDoc);
    }

    public get value(): string {
      return this._value;
    }

    public set value(v: string) {
      this._value = String(v);
    }

    public get checked(): boolean {
      return this._checked;
    }

    public set checked(v: boolean) {
      this._checked = Boolean(v);
    }
  }

  class ShimHTMLSelectElement extends ShimHTMLElement {
    private _value = '';
    public selectedIndex = 0;
    public multiple = false;
    public disabled = false;

    constructor(ownerDoc: ShimDocument) {
      super('select', ownerDoc);
    }

    public get value(): string {
      return this._value;
    }

    public set value(v: string) {
      this._value = String(v);
    }

    public get options(): ShimElement[] {
      return this.children.filter((el) => el.tagName === 'OPTION');
    }
  }

  class ShimHTMLButtonElement extends ShimHTMLElement {
    public type = 'button';
    public disabled = false;

    constructor(ownerDoc: ShimDocument) {
      super('button', ownerDoc);
    }
  }

  class ShimHTMLIFrameElement extends ShimHTMLElement {
    public contentWindow: unknown = null;

    constructor(ownerDoc: ShimDocument) {
      super('iframe', ownerDoc);
    }
  }

  class ShimDocument extends ShimNode {
    public defaultView: unknown = null;
    public readonly documentElement: ShimHTMLElement;
    public readonly head: ShimHTMLElement;
    public readonly body: ShimHTMLElement;
    public activeElement: ShimElement | null = null;

    constructor() {
      super(9, '#document', null);
      this.documentElement = new ShimHTMLElement('html', this);
      this.head = new ShimHTMLElement('head', this);
      this.body = new ShimHTMLElement('body', this);
      this.documentElement.appendChild(this.head);
      this.documentElement.appendChild(this.body);
      this.appendChild(this.documentElement);
      this.activeElement = this.body;
    }

    public createElement(tagName: string): ShimHTMLElement {
      const lower = tagName.toLowerCase();
      if (lower === 'canvas') return new ShimHTMLCanvasElement(this);
      if (lower === 'input') return new ShimHTMLInputElement(this);
      if (lower === 'select') return new ShimHTMLSelectElement(this);
      if (lower === 'button') return new ShimHTMLButtonElement(this);
      return new ShimHTMLElement(lower, this);
    }

    public createElementNS(namespaceURI: string | null, qualifiedName: string): ShimElement {
      if (namespaceURI === 'http://www.w3.org/2000/svg') {
        return new ShimSVGElement(qualifiedName, this);
      }
      return this.createElement(qualifiedName);
    }

    public createTextNode(data: string): ShimText {
      return new ShimText(data, this);
    }

    public createComment(data: string): ShimComment {
      return new ShimComment(data, this);
    }

    public createDocumentFragment(): ShimDocumentFragment {
      return new ShimDocumentFragment(this);
    }
  }

  class ShimResizeObserver {
    public observe(_target: unknown): void {}
    public unobserve(_target: unknown): void {}
    public disconnect(): void {}
  }

  const doc = new ShimDocument();
  const winTarget = new ShimEventTarget();
  let rafId = 0;

  const win: Record<string, unknown> = {
    document: doc,
    devicePixelRatio: 1,
    Node: ShimNode,
    Element: ShimElement,
    HTMLElement: ShimHTMLElement,
    HTMLCanvasElement: ShimHTMLCanvasElement,
    HTMLInputElement: ShimHTMLInputElement,
    HTMLSelectElement: ShimHTMLSelectElement,
    HTMLButtonElement: ShimHTMLButtonElement,
    HTMLIFrameElement: ShimHTMLIFrameElement,
    SVGElement: ShimSVGElement,
    Event: ShimEvent,
    CustomEvent: ShimCustomEvent,
    MouseEvent: ShimMouseEvent,
    PointerEvent: ShimPointerEvent,
    ResizeObserver: ShimResizeObserver,
    addEventListener: winTarget.addEventListener.bind(winTarget),
    removeEventListener: winTarget.removeEventListener.bind(winTarget),
    dispatchEvent: winTarget.dispatchEvent.bind(winTarget),
    getComputedStyle: () => createStyleObject(),
    requestAnimationFrame: (cb: FrameRequestCallback) => {
      rafId += 1;
      void cb;
      return rafId;
    },
    cancelAnimationFrame: (_id: number) => {},
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  };
  win.window = win;
  win.self = win;
  doc.defaultView = win;

  setGlobal('window', win);
  setGlobal('document', doc);
  setGlobal('Node', ShimNode);
  setGlobal('Element', ShimElement);
  setGlobal('HTMLElement', ShimHTMLElement);
  setGlobal('HTMLCanvasElement', ShimHTMLCanvasElement);
  setGlobal('HTMLInputElement', ShimHTMLInputElement);
  setGlobal('HTMLSelectElement', ShimHTMLSelectElement);
  setGlobal('HTMLButtonElement', ShimHTMLButtonElement);
  setGlobal('HTMLIFrameElement', ShimHTMLIFrameElement);
  setGlobal('SVGElement', ShimSVGElement);
  setGlobal('Event', ShimEvent);
  setGlobal('CustomEvent', ShimCustomEvent);
  setGlobal('MouseEvent', ShimMouseEvent);
  setGlobal('PointerEvent', ShimPointerEvent);
  setGlobal('ResizeObserver', ShimResizeObserver);
  setGlobal('devicePixelRatio', 1);
  setGlobal('requestAnimationFrame', win.requestAnimationFrame);
  setGlobal('cancelAnimationFrame', win.cancelAnimationFrame);
  setGlobal('IS_REACT_ACT_ENVIRONMENT', true);

  return () => {
    for (const [key, desc] of savedDescriptors.entries()) {
      if (desc === undefined) {
        delete g[key];
      } else {
        Object.defineProperty(g, key, desc);
      }
    }
  };
}

// ============================================================================
// Telemetry Sanity Helper
// ============================================================================

function assertCursorFinite(c: Readonly<TelemetrySampleCursor>): void {
  expect(Number.isFinite(c.time_s)).toBe(true);
  expect(Number.isFinite(c.stroke_m)).toBe(true);
  expect(Number.isFinite(c.strokePct)).toBe(true);
  expect(Number.isFinite(c.shaftVel_mps)).toBe(true);
  expect(Number.isFinite(c.wheelTravel_m)).toBe(true);
  expect(Number.isFinite(c.terrainZ_m)).toBe(true);
  expect(Number.isFinite(c.sprungZ_m)).toBe(true);
  expect(Number.isFinite(c.unsprungZ_m)).toBe(true);
  expect(Number.isFinite(c.sprungAccG)).toBe(true);
  expect(Number.isFinite(c.springForce_N)).toBe(true);
  expect(Number.isFinite(c.dampingForce_N)).toBe(true);
  expect(Number.isFinite(c.hboForce_N)).toBe(true);
  expect(Number.isFinite(c.tyreForce_N)).toBe(true);
  expect(Number.isFinite(c.rockerAngle_rad)).toBe(true);
}

// ============================================================================
// Verification Gate 2 Test Suite
// ============================================================================

describe('Verification Gate 2: Zero-Commit React <Profiler> & Tab-Switch dt_wall Resilience', () => {
  let restoreDom: (() => void) | null = null;
  let activeRoot: Root | null = null;
  let activeContainer: HTMLDivElement | null = null;

  beforeAll(() => {
    restoreDom = installMinimalDomShim();
  });

  afterAll(() => {
    if (activeRoot) {
      act(() => {
        activeRoot?.unmount();
      });
      activeRoot = null;
    }
    if (activeContainer?.parentNode) {
      activeContainer.parentNode.removeChild(activeContainer);
      activeContainer = null;
    }
    restoreDom?.();
    restoreDom = null;
  });

  beforeEach(() => {
    if (activeRoot) {
      act(() => {
        activeRoot?.unmount();
      });
      activeRoot = null;
    }
    if (activeContainer?.parentNode) {
      activeContainer.parentNode.removeChild(activeContainer);
      activeContainer = null;
    }

    const store = useSimConfigStore.getState();
    store.clearBaseline();
    store.setSimulationMode('trailRun');
    store.setViewportMode('fullBike');
    store.setPlatform('fox38');
    store.setWheelSetup('29er');
    store.resetPlatformDefaults();
    store.setTrailScenario('mixedEnduro');
    store.setRiderSpeed(TRAIL_SCENARIOS.mixedEnduro.defaultSpeed_mps);

    playbackController.setMode('trailRun');
    playbackController.setPlaybackRate(1.0);
    playbackController.setLoop(true);
    playbackController.play();
  });

  function mountDashboard(onRender: ProfilerOnRenderCallback): void {
    activeContainer = document.createElement('div');
    document.body.appendChild(activeContainer);
    activeRoot = createRoot(activeContainer);
    act(() => {
      activeRoot!.render(
        <Profiler id="dashboard" onRender={onRender}>
          <DashboardLayout />
        </Profiler>,
      );
    });
  }

  it('1. Trail Run 300-frame 60 fps playback produces 0 React commits and finite telemetry', () => {
    const tuning = getDefaultTuningForPlatform('fox38');
    const trailConfig = {
      scenarioId: 'mixedEnduro' as const,
      riderSpeed_mps: TRAIL_SCENARIOS.mixedEnduro.defaultSpeed_mps,
    };

    const result = runTrailSimulation(tuning, trailConfig);
    playbackController.ingestTrailRun({
      slab: result.slab,
      curves: result.curves,
      staticSag: result.staticSag,
      tuning,
    });
    playbackController.scrubTo(0);

    useSimConfigStore.getState().setRunResult({
      staticSag: result.staticSag,
      kpis: result.kpis,
      computeTime_ms: result.computeTime_ms,
    });

    let commitCount = 0;
    const onRender: ProfilerOnRenderCallback = () => {
      commitCount += 1;
    };

    mountDashboard(onRender);
    act(() => {
      useSimConfigStore.getState().pinBaseline();
    });

    // Initial mount + baseline pin committed; reset counter before 60 fps loop
    expect(commitCount).toBeGreaterThan(0);
    commitCount = 0;

    act(() => {
      for (let frame = 0; frame < 300; frame++) {
        playbackController.tick(1 / 60);
      }
    });

    const view = playbackController.getFrameView();
    expect(commitCount).toBe(0);
    expect(view.playheadTime_s).toBeCloseTo(5.0, 2);
    assertCursorFinite(view.current);
    expect(view.ghost).not.toBeNull();
    if (view.ghost) {
      assertCursorFinite(view.ghost);
    }
  });

  it('2. Live Dyno Shaker 300-frame 60 fps streaming produces 0 React commits and active stroke oscillation', () => {
    let commitCount = 0;
    const onRender: ProfilerOnRenderCallback = () => {
      commitCount += 1;
    };

    const store = useSimConfigStore.getState();
    store.setSimulationMode('liveDyno');
    const liveTuning = useSimConfigStore.getState().tuning;
    const dynoConfig = useSimConfigStore.getState().liveDyno;

    const stepper = new LiveSimulationStepper(
      'liveDyno',
      liveTuning,
      useSimConfigStore.getState().liveDrop,
      dynoConfig,
    );

    // Seed initial live packet before mounting
    playbackController.ingestLiveTick({
      packet: stepper.getPacket(),
      curves: stepper.getCurves(),
      staticSag: stepper.getStaticSag(),
      tuning: liveTuning,
    });

    mountDashboard(onRender);

    // Flush initial render and reset commit counter
    expect(commitCount).toBeGreaterThan(0);
    commitCount = 0;

    let minStroke_m = Number.POSITIVE_INFINITY;
    let maxStroke_m = Number.NEGATIVE_INFINITY;

    act(() => {
      for (let frame = 0; frame < 300; frame++) {
        stepper.advance(1 / 60);
        playbackController.ingestLiveTick({
          packet: stepper.getPacket(),
          curves: stepper.getCurves(),
          staticSag: stepper.getStaticSag(),
          tuning: liveTuning,
        });
        playbackController.tick(1 / 60);

        const current = playbackController.getFrameView().current;
        if (current.stroke_m < minStroke_m) minStroke_m = current.stroke_m;
        if (current.stroke_m > maxStroke_m) maxStroke_m = current.stroke_m;
      }
    });

    expect(commitCount).toBe(0);
    assertCursorFinite(playbackController.getFrameView().current);
    expect(maxStroke_m).toBeGreaterThan(minStroke_m);
    expect(maxStroke_m - minStroke_m).toBeGreaterThan(0.01);
  });

  it('3. Background tab-switch 5,000 ms & 10,000 ms dt_wall spikes clamp strictly to 50 ms', () => {
    const fox38Tuning = getDefaultTuningForPlatform('fox38');
    const maxStroke_m = SUSPENSION_MODELS.fox38.maxStroke_m;

    // 3a. Live Drop mode
    const dropStepper = new LiveSimulationStepper('liveDrop', fox38Tuning, { dropHeight_m: 1.2 });
    const dropTicks5s = dropStepper.advance(5.0);
    expect(dropTicks5s).toBe(50);
    expect(dropStepper.getSimTime_s()).toBeCloseTo(MAX_LIVE_DT_WALL_S, 6);
    assertCursorFinite(dropStepper.getLatestSample());
    expect(dropStepper.getLatestSample().stroke_m).toBeGreaterThanOrEqual(-0.005);
    expect(dropStepper.getLatestSample().stroke_m).toBeLessThanOrEqual(maxStroke_m);

    const dropTicks10s = dropStepper.advance(10.0);
    expect(dropTicks10s).toBe(50);
    expect(dropStepper.getSimTime_s()).toBeCloseTo(2 * MAX_LIVE_DT_WALL_S, 6);
    assertCursorFinite(dropStepper.getLatestSample());
    expect(dropStepper.getLatestSample().stroke_m).toBeGreaterThanOrEqual(-0.005);
    expect(dropStepper.getLatestSample().stroke_m).toBeLessThanOrEqual(maxStroke_m);

    // 3b. Live Dyno mode
    const dynoTuning = { ...fox38Tuning, rigMode: 'directBench' as const };
    const dynoStepper = new LiveSimulationStepper('liveDyno', dynoTuning);
    const dynoTicks5s = dynoStepper.advance(5.0);
    expect(dynoTicks5s).toBe(50);
    expect(dynoStepper.getSimTime_s()).toBeCloseTo(MAX_LIVE_DT_WALL_S, 6);
    assertCursorFinite(dynoStepper.getLatestSample());
    expect(dynoStepper.getLatestSample().stroke_m).toBeGreaterThanOrEqual(0);
    expect(dynoStepper.getLatestSample().stroke_m).toBeLessThanOrEqual(maxStroke_m);

    const dynoTicks10s = dynoStepper.advance(10.0);
    expect(dynoTicks10s).toBe(50);
    expect(dynoStepper.getSimTime_s()).toBeCloseTo(2 * MAX_LIVE_DT_WALL_S, 6);
    assertCursorFinite(dynoStepper.getLatestSample());
    expect(dynoStepper.getLatestSample().stroke_m).toBeGreaterThanOrEqual(0);
    expect(dynoStepper.getLatestSample().stroke_m).toBeLessThanOrEqual(maxStroke_m);

    // 3c. PlaybackController.tick(5.0) during Trail Run
    const result = runTrailSimulation(fox38Tuning, {
      scenarioId: 'mixedEnduro',
      riderSpeed_mps: TRAIL_SCENARIOS.mixedEnduro.defaultSpeed_mps,
    });
    playbackController.setMode('trailRun');
    playbackController.ingestTrailRun({
      slab: result.slab,
      curves: result.curves,
      staticSag: result.staticSag,
      tuning: fox38Tuning,
    });
    playbackController.setPlaybackRate(0.5);
    playbackController.play();
    playbackController.scrubTo(2.0);

    const before_s = playbackController.getFrameView().playheadTime_s;
    playbackController.tick(5.0);
    const after_s = playbackController.getFrameView().playheadTime_s;
    const rate = playbackController.getTransportSnapshot().playbackRate;
    const duration_s = result.slab.duration_s;

    const delta_s =
      after_s >= before_s ? after_s - before_s : duration_s - before_s + after_s;
    expect(delta_s).toBeLessThanOrEqual(0.05 * rate + 1e-9);
    expect(delta_s).toBeCloseTo(0.05 * rate, 6);
  });

  it('4. Isolated <-> Full Bike mode switch preserves pinned A/B ghost baseline and playhead time', () => {
    const tuning = getDefaultTuningForPlatform('fox38');
    const result = runTrailSimulation(tuning, {
      scenarioId: 'mixedEnduro',
      riderSpeed_mps: TRAIL_SCENARIOS.mixedEnduro.defaultSpeed_mps,
    });

    playbackController.setMode('trailRun');
    playbackController.ingestTrailRun({
      slab: result.slab,
      curves: result.curves,
      staticSag: result.staticSag,
      tuning,
    });
    playbackController.pause();
    playbackController.scrubTo(3.42);

    useSimConfigStore.getState().setRunResult({
      staticSag: result.staticSag,
      kpis: result.kpis,
      computeTime_ms: result.computeTime_ms,
    });

    mountDashboard(() => {});

    act(() => {
      useSimConfigStore.getState().pinBaseline();
    });

    const playheadBefore = playbackController.getFrameView().playheadTime_s;
    const baselineBefore = playbackController.getPinnedBaseline();
    expect(baselineBefore).not.toBeNull();
    const labelBefore = baselineBefore!.label;
    const springSampleBefore = baselineBefore!.curves.dynamicSpringForce_N[64];
    const damperSampleBefore = baselineBefore!.curves.damperForce_N[64];

    act(() => {
      useSimConfigStore.getState().setViewportMode('isolated');
    });
    expect(useSimConfigStore.getState().viewportMode).toBe('isolated');
    expect(playbackController.getPinnedBaseline()).not.toBeNull();
    expect(playbackController.getFrameView().playheadTime_s).toBe(playheadBefore);

    act(() => {
      useSimConfigStore.getState().setViewportMode('fullBike');
    });
    expect(useSimConfigStore.getState().viewportMode).toBe('fullBike');

    const baselineAfter = playbackController.getPinnedBaseline();
    expect(baselineAfter).not.toBeNull();
    expect(baselineAfter!.label).toBe(labelBefore);
    expect(baselineAfter!.curves.dynamicSpringForce_N[64]).toBe(springSampleBefore);
    expect(baselineAfter!.curves.damperForce_N[64]).toBe(damperSampleBefore);
    expect(playbackController.getFrameView().playheadTime_s).toBe(playheadBefore);
  });
});
