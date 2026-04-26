import "@testing-library/jest-dom";

// jsdom에 ResizeObserver가 없으므로 stub 주입 (recharts·차트 컴포넌트가 의존)
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = ResizeObserverStub;
}
