/**
 * Each Office character's job — the same in every business type, the way it was
 * in the show (owner's rule, 2026-09-23).
 *
 * A business type chooses WHICH characters are on its team and how each job
 * reads for that trade (a restaurant's Oscar watches food cost; a CPA's watches
 * retainers). It never changes WHAT the job is: Oscar is always finance, Dwight
 * always sales. `office-pack-fixtures.test.cjs` holds every shipped pack to this
 * map, so a pack can't quietly give a character a different job again.
 *
 * Michael is not here: he is the office manager on every team, not a pack role.
 */

export const OFFICE_ROLES = {
  oscar: { role: 'Finans', folder: 'Finans' },
  dwight: { role: 'Satış Müdürü', folder: 'Satis' },
  kelly: { role: 'Müşteri Destek', folder: 'MusteriDestek' },
  pam: { role: 'Yönetici Asistanı', folder: 'YoneticiAsistani' },
  ryan: { role: 'Pazarlama', folder: 'Pazarlama' },
  sadiq: { role: 'BT Güvenliği', folder: 'BTGuvenligi' },
  toby: { role: 'İnsan Kaynakları', folder: 'InsanKaynaklari' },
  nick: { role: 'Bilgi İşlem', folder: 'BilgiIslem' },
  creed: { role: 'Kalite Kontrol', folder: 'KaliteKontrol' },
  meredith: { role: 'Tedarik', folder: 'Tedarik' },
  darryl: { role: 'Stok ve Kargo', folder: 'StokKargo' },
  // This fork's pack gives these three a job of their own (core.json), so a
  // hire that picks one starts from that job, not from sales or finance.
  stanley: { role: 'Reklam Analisti', folder: 'ReklamAnalisti' },
  andy: { role: 'Sosyal Medyacı', folder: 'SosyalMedya' },
  angela: { role: 'KPI Analisti', folder: 'KpiAnalisti' }
} as const;

/** The departments the studio seats people in; `team` is the general pod. */
export type OfficeDepartment = 'front-desk' | 'support' | 'sales' | 'finance' | 'marketing' | 'people' | 'it' | 'operations' | 'team';

/** The fields a department is read from. */
export interface DepartmentSource { id: string; character?: string; description?: string; sourceCard?: string }

/** Turkish job words (this fork's roles are Turkish). `\b` and `/i` do not
 *  know Turkish letters, so the start of a word is spelled out. */
const TR = '(?<![\\p{L}\\p{N}])';
const KEYWORDS: [RegExp, OfficeDepartment][] = [
  [new RegExp(`${TR}(pazarlama|reklam|sosyal medya|metin yazar|[iİ]çerik|marka)`, 'iu'), 'marketing'],
  [new RegExp(`${TR}sat[ıI]ş`, 'iu'), 'sales'],
  [new RegExp(`${TR}(ön büro|asistan|sekreter|resepsiyon)`, 'iu'), 'front-desk'],
  [new RegExp(`${TR}(destek|m[üÜ]şteri)`, 'iu'), 'support'],
  [new RegExp(`${TR}(finans|muhasebe|fatura|bordro)`, 'iu'), 'finance'],
  [new RegExp(`${TR}([iİ]nsan kaynaklar|personel)`, 'iu'), 'people'],
  [new RegExp(`${TR}(bilgi [iİ]şlem|yazılım|güvenli[kğ])`, 'iu'), 'it'],
  [new RegExp(`${TR}(operasyon|tedarik|stok|depo|kargo|lojistik|kalite)`, 'iu'), 'operations'],
  [/\b(sales|business development|account exec)/i, 'sales'],
  [/\b(admin|assistant|front desk|reception|executive|office coordinator)/i, 'front-desk'],
  [/\b(support|customer|service|success|help ?desk)/i, 'support'],
  [/\b(financ|accountan|accounting|bookkeep|billing|payroll|cfo|controller)/i, 'finance'],
  [/\b(market|social|content|brand|seo|community)/i, 'marketing'],
  [/\b(hr\b|human resources|people|recruit|talent)/i, 'people'],
  // "IT" only in capitals: the word "it" in a role line is not a department.
  [/\bIT\b/, 'it'],
  [/\b(engineer|security|developer|devops|systems)/i, 'it'],
  [/\b(supply|inventory|shipping|logistic|quality|warehouse|procure|purchas)/i, 'operations']
];

const ROLES = OFFICE_ROLES as Record<string, { role: string }>;

function fromText(text?: string): OfficeDepartment | null {
  if (!text) return null;
  for (const [re, dept] of KEYWORDS) if (re.test(text)) return dept;
  return null;
}

/** The department a team member sits in, the same in the studio and in main
 *  (Company foundations reads a member's job from it). The job card they were
 *  hired with decides first (a hire can bring a job that is not the
 *  character's usual one); a pack member's id is its card's. Then the
 *  character's usual job, then the start of their role line, else the general
 *  team pod. */
export function departmentOf(a: DepartmentSource): OfficeDepartment {
  const card = a.sourceCard?.split('/').pop();
  return fromText(card ? ROLES[card]?.role : undefined)
    ?? (a.sourceCard ? null : fromText(ROLES[a.id]?.role))
    // The title the owner wrote comes before the character's usual job (this
    // fork): a second marketer drawn as Kelly sits with Marketing, not Support.
    ?? fromText(titleOf(a.description))
    ?? (a.sourceCard ? null : fromText(a.character ? ROLES[a.character]?.role : undefined))
    ?? 'team';
}

/** The title of a role line ("Pazarlama: writes the copy" gives "Pazarlama"),
 *  so a word in the description never picks the department. A line with no
 *  title is read by its start, as before. */
function titleOf(description?: string): string | undefined {
  if (!description) return undefined;
  const at = description.indexOf(': ');
  return at > 0 && at <= 40 ? description.slice(0, at) : description.slice(0, 60);
}
