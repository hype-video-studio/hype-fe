import type { InjectionKey } from 'vue';
export type Track = { defaultSize?: string | number; minSize: number };
export type Axis = 'column' | 'row';
export type Placement = {
  column?: number;
  row?: number;
  columnSpan?: number;
  rowSpan?: number;
};
export const gridKey: InjectionKey<{
  metrics(
    axis: Axis,
    boundary: number
  ): { now: number; min: number; max: number };
  reset(axis: Axis, boundary: number): void;
  sizes(axis: Axis): number[];
  move(axis: Axis, boundary: number, initial: number[], delta: number): void;
}> = Symbol('resize-grid');
