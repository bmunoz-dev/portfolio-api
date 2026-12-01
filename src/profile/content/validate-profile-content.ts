import { PROFILE_SECTIONS, type ProfileContent } from '../profile.types.js';

const MAX_HEADLINE_LENGTH = 14;

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isNonEmptyString = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0;

export function validateProfileContent(
  content: unknown,
  label: string,
): ProfileContent {
  const problems: string[] = [];
  const report = (path: string, problem: string) =>
    problems.push(`${label}: ${path} ${problem}`);

  if (!isPlainObject(content)) {
    report('content', 'is not an object');
  } else {
    for (const section of PROFILE_SECTIONS) {
      const value = content[section];
      if (value === undefined) {
        report(section, 'is missing');
        continue;
      }
      if (!isPlainObject(value)) {
        report(section, 'is not an object');
        continue;
      }

      const { headline, data } = value;
      if (
        !Array.isArray(headline) ||
        headline.length !== 2 ||
        !headline.every(isNonEmptyString)
      ) {
        report(`${section}.headline`, 'must be exactly two non-empty strings');
      } else {
        headline.forEach((line: string, i) => {
          // Code points on purpose: the limit is visual, not UTF-16 units.
          // oxlint-disable-next-line typescript/no-misused-spread
          if ([...line].length > MAX_HEADLINE_LENGTH) {
            report(
              `${section}.headline[${i}]`,
              `is longer than ${MAX_HEADLINE_LENGTH} characters`,
            );
          }
        });
      }

      if (!isPlainObject(data)) {
        report(`${section}.data`, 'must be a plain object');
      } else if (section === 'drops') {
        const items = data.items;
        if (!Array.isArray(items) || items.length === 0) {
          report('drops.data.items', 'must be a non-empty array');
        } else {
          items.forEach((item: unknown, i) => {
            if (
              !isPlainObject(item) ||
              !isNonEmptyString(item.title) ||
              !isNonEmptyString(item.key)
            ) {
              report(
                `drops.data.items[${i}]`,
                'must have a non-empty title and key',
              );
            }
          });
        }
      }
    }
  }

  if (problems.length > 0) throw new Error(problems.join('\n'));
  return content as ProfileContent;
}

export function validateProfileParity(
  a: ProfileContent,
  b: ProfileContent,
  labels: [string, string],
): void {
  const [la, lb] = labels;
  const problems: string[] = [];
  for (const section of PROFILE_SECTIONS) {
    const keysA = Object.keys(a[section].data).sort();
    const keysB = Object.keys(b[section].data).sort();
    if (keysA.join('\u0000') !== keysB.join('\u0000')) {
      problems.push(
        `${section}.data keys differ: ${la} [${keysA.join(', ')}] vs ${lb} [${keysB.join(', ')}]`,
      );
    }
  }
  const countA = (a.drops.data.items as unknown[]).length;
  const countB = (b.drops.data.items as unknown[]).length;
  if (countA !== countB) {
    problems.push(
      `drops.data.items length differs: ${la} ${countA} vs ${lb} ${countB}`,
    );
  }
  if (problems.length > 0) throw new Error(problems.join('\n'));
}
