import { expect } from 'chai';
import type { Level, Principle } from '../src/lib/evaluation';
import { Guideline, ModuleReport, ModuleType, Tester } from '../src/lib/evaluation';

class DummyGuideline extends Guideline {
  private readonly code: string;
  private readonly mapping: string;
  private readonly principle: Principle;
  private readonly level: Level;

  constructor(code: string, mapping: string, principle: Principle, level: Level) {
    super();
    this.code = code;
    this.mapping = mapping;
    this.principle = principle;
    this.level = level;
  }

  public getCode(): string {
    return this.code;
  }

  public getMapping(): string {
    return this.mapping;
  }

  public hasPrincipleAndLevels(principles: Principle[], levels: Level[]): boolean {
    return principles.includes(this.principle) && levels.includes(this.level);
  }

  public execute(): void {
    // Not needed, only the configuration is tested.
  }

  public getFinalResults(): never {
    throw new Error('Not implemented.');
  }
}

class DummyTester extends Tester {
  public init(): this {
    const guidelines = [
      new DummyGuideline('QW-ACT-R1', '2779a5', 'Operable', 'A'),
      new DummyGuideline('QW-ACT-R2', 'b5c3f8', 'Understandable', 'A'),
      new DummyGuideline('QW-ACT-R3', '5b7ae0', 'Understandable', 'AA'),
      new DummyGuideline('QW-ACT-R9', 'b20e66', 'Operable', 'AAA')
    ];
    for (const guideline of guidelines) {
      this.assertions.set(guideline.getCode(), guideline);
      this.toExecute[guideline.getCode()] = true;
    }
    return this;
  }

  public execute(): void {
    // Not needed, only the configuration is tested.
  }

  public getCodesToExecute(): string[] {
    return Object.keys(this.toExecute).filter((code) => this.toExecute[code]);
  }
}

describe('Tester configuration', function () {
  let tester: DummyTester;

  beforeEach(() => {
    tester = new DummyTester(new ModuleReport(ModuleType.ACT_RULES)).init();
  });

  it('Excludes assertions by code or mapping', function () {
    tester.configureExcluded(['qw-act-r1', 'b20e66']);
    expect(tester.getCodesToExecute()).to.deep.equal(['QW-ACT-R2', 'QW-ACT-R3']);
  });

  // Regression tests for https://github.com/qualweb/qualweb/issues/235
  it('Keeps the level filter when excluding assertions', function () {
    tester.configureByPrinciplesAndLevels(undefined, ['A', 'AA']);
    tester.configureExcluded(['QW-ACT-R3']);
    expect(tester.getCodesToExecute()).to.deep.equal(['QW-ACT-R1', 'QW-ACT-R2']);
  });

  it('Keeps the principle filter when excluding assertions', function () {
    tester.configureByPrinciplesAndLevels(['Understandable']);
    tester.configureExcluded(['QW-ACT-R3']);
    expect(tester.getCodesToExecute()).to.deep.equal(['QW-ACT-R2']);
  });

  it('Keeps the included assertions when excluding assertions', function () {
    tester.configureIncluded(['QW-ACT-R1', 'QW-ACT-R2']);
    tester.configureExcluded(['QW-ACT-R2']);
    expect(tester.getCodesToExecute()).to.deep.equal(['QW-ACT-R1']);
  });

  it('Executes only the included assertions', function () {
    tester.configureIncluded(['QW-ACT-R1']);
    expect(tester.getCodesToExecute()).to.deep.equal(['QW-ACT-R1']);
  });
});
