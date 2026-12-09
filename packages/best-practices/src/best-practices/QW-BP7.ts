import type { QWElement } from '@qualweb/qw-element';
import { ElementExists } from '@qualweb/util/applicability';
import { Test, Verdict } from '@qualweb/core/evaluation';
import { BestPractice } from '../lib/BestPractice.object';


class QW_BP7 extends BestPractice {
  @ElementExists
  execute(element: QWElement): void {
    const test = new Test();

    const titleText = element.getElementText().replace(/\s/g, '');

    if (!QW_BP7.looksLikeAsciiArt(titleText)) {
      test.verdict = Verdict.PASSED;
      test.resultCode = `P1`;
    } else {
      test.verdict = Verdict.FAILED;
      test.resultCode = `F1`;
    }

    test.addElement(element);
    this.addTestResult(test);
  }

  /**
   * A title (with whitespace already removed) looks like ASCII art when it
   * has four or more punctuation characters in a row, or when it is made only
   * of punctuation (two or more characters). An ellipsis on its own ("..." or
   * "\u2026") is a real punctuation mark, so it is the one exception.
   *
   * Punctuation is the ASCII set of POSIX [[:punct:]] plus the ellipsis
   * character. The rule was once written as the PHP/PCRE pattern
   * '@([[:punct:]]{4,})@iU', which JavaScript reads as a different
   * expression, so it never matched.
   */
  private static looksLikeAsciiArt(titleText: string): boolean {
    const punctuation = '[!-/:-@[-`{-~\u2026]';
    if (new RegExp(`${punctuation}{4,}`).test(titleText)) {
      return true;
    }
    const isEllipsis = /^(\.\.\.|\u2026)$/.test(titleText);
    return !isEllipsis && new RegExp(`^${punctuation}{2,}$`).test(titleText);
  }
}

export { QW_BP7 };
