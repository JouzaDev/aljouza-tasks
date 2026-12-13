// أدوات مساعدة لقسم الفواتير الضريبية (التفقيط العربي، التاريخ الهجري، ورمز ZATCA المرحلة الأولى)

export function formatGregorianSlash(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatHijriDate(isoDate: string): string {
  if (!isoDate) return '';
  try {
    const [y, m, d] = isoDate.split('-').map((n) => parseInt(n, 10));
    if (!y || !m || !d) return '';
    const date = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    const formatted = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
    return formatted.replace('هـ', '').trim() + ' هجري';
  } catch {
    return '';
  }
}

/**
 * تفقيط الأرقام إلى اللغة العربية (بالريال السعودي والهللات)
 */
export function numberToArabicWords(amount: number): string {
  const safeAmount = Math.max(0, Number(amount) || 0);
  const integerPart = Math.floor(safeAmount);
  const decimalPart = Math.round((safeAmount - integerPart) * 100);

  const ones = [
    '',
    'واحد',
    'اثنان',
    'ثلاثة',
    'أربعة',
    'خمسة',
    'ستة',
    'سبعة',
    'ثمانية',
    'تسعة',
    'عشرة',
    'أحد عشر',
    'اثنا عشر',
    'ثلاثة عشر',
    'أربعة عشر',
    'خمسة عشر',
    'ستة عشر',
    'سبعة عشر',
    'ثمانية عشر',
    'تسعة عشر',
  ];

  const tens = [
    '',
    'عشرة',
    'عشرون',
    'ثلاثون',
    'أربعون',
    'خمسون',
    'ستون',
    'سبعون',
    'ثمانون',
    'تسعون',
  ];

  const hundreds = [
    '',
    'مائة',
    'مائتان',
    'ثلاثمائة',
    'أربعمائة',
    'خمسمائة',
    'ستمائة',
    'سبعمائة',
    'ثمانمائة',
    'تسعمائة',
  ];

  function convertUnder1000(n: number): string {
    if (n === 0) return '';
    const parts: string[] = [];
    const h = Math.floor(n / 100);
    const rem = n % 100;

    if (h > 0) parts.push(hundreds[h]);

    if (rem > 0) {
      if (rem < 20) {
        parts.push(ones[rem]);
      } else {
        const u = rem % 10;
        const t = Math.floor(rem / 10);
        if (u > 0) {
          parts.push(`${ones[u]} و${tens[t]}`);
        } else {
          parts.push(tens[t]);
        }
      }
    }
    return parts.join(' و');
  }

  function convertInteger(n: number): string {
    if (n === 0) return 'صفر';

    const millions = Math.floor(n / 1_000_000);
    const thousands = Math.floor((n % 1_000_000) / 1000);
    const rest = n % 1000;

    const parts: string[] = [];

    if (millions > 0) {
      if (millions === 1) parts.push('مليون');
      else if (millions === 2) parts.push('مليونان');
      else if (millions >= 3 && millions <= 10) parts.push(`${convertUnder1000(millions)} ملايين`);
      else parts.push(`${convertUnder1000(millions)} مليوناً`);
    }

    if (thousands > 0) {
      if (thousands === 1) parts.push('ألف');
      else if (thousands === 2) parts.push('ألفان');
      else if (thousands >= 3 && thousands <= 10) parts.push(`${convertUnder1000(thousands)} آلاف`);
      else parts.push(`${convertUnder1000(thousands)} ألفاً`);
    }

    if (rest > 0) {
      parts.push(convertUnder1000(rest));
    }

    return parts.join(' و');
  }

  const riyalsText = `${convertInteger(integerPart)} ريال سعودي`;
  if (decimalPart > 0) {
    const halalasText = `${convertInteger(decimalPart)} هللة`;
    return `${riyalsText} و${halalasText} فقط لا غير`;
  }
  return `${riyalsText} فقط لا غير`;
}

/**
 * توليد حمولة رمز الاستجابة السريع المتوافق مع المرحلة الأولى للفوترة الإلكترونية (ZATCA TLV Base64)
 */
export function buildZatcaPhase1TlvBase64(params: {
  sellerName: string;
  vatNumber: string;
  timestampIso: string;
  totalWithVat: number;
  vatAmount: number;
}): string {
  const encoder = new TextEncoder();

  function encodeTlvTag(tag: number, value: string): Uint8Array {
    const valueBytes = encoder.encode(value || '');
    const tlv = new Uint8Array(2 + valueBytes.length);
    tlv[0] = tag;
    tlv[1] = valueBytes.length;
    tlv.set(valueBytes, 2);
    return tlv;
  }

  const tags = [
    encodeTlvTag(1, params.sellerName),
    encodeTlvTag(2, params.vatNumber),
    encodeTlvTag(3, params.timestampIso),
    encodeTlvTag(4, params.totalWithVat.toFixed(2)),
    encodeTlvTag(5, params.vatAmount.toFixed(2)),
  ];

  const totalLength = tags.reduce((sum, arr) => sum + arr.length, 0);
  const combined = new Uint8Array(totalLength);
  let offset = 0;
  for (const tagArr of tags) {
    combined.set(tagArr, offset);
    offset += tagArr.length;
  }

  // Convert Uint8Array to Base64 cleanly in both browser and Node.js
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(combined).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < combined.length; i++) {
    binary += String.fromCharCode(combined[i]);
  }
  return btoa(binary);
}
