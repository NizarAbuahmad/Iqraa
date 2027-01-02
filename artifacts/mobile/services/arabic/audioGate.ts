/**
 * The Arabic corner's audio gate. The corner ships silent: a clip plays only
 * when its slug is on the reviewed list AND a base URL is configured. Both are
 * empty today, so nothing is audible until a person has listened to a clip and
 * added its slug here. Pure: no React Native, loadable by `node --test`.
 */

/** Slugs of clips a person has listened to and approved. Append only after listening. */
export const ARABIC_AUDIO_REVIEWED: ReadonlySet<string> = new Set<string>([
  'a1d3499ad', // الواو
  'a1fa1ed5a', // النون
  'a3ba2b0d5', // الراء
  'a3cdeede4', // الخاء
  'a436b2ffb', // الهمزة
  'a4631ba74', // الغين
  'a48e8709b', // الجيم
  'a57c89ac4', // الميم
  'a5e3d9cc2', // الباء
  'a601322d1', // الزاي
  'a6038557f', // الصاد
  'a7bd08901', // الذال
  'a82267a72', // الظاء
  'a85f0cf85', // الفاء
  'a87221e70', // القاف
  'a8f312801', // التاء المفتوحة
  'a9ad60437', // الطاء
  'aa4928567', // الهاء
  'aa5a8fb6e', // الضاد
  'ab3e85e96', // الشين
  'acb22d8a8', // الياء
  'ada169e6b', // الكاف
  'adbc7cad9', // الحاء
  'ae20fdac2', // اللام
  'aee8f1583', // الثاء
  'aefe87c1b', // السين
  'af4248960', // الدال
  'af761f60a', // الأَلِف
  'afaf5c199', // التاء المربوطة
  'affc4d079', // العين
  'a1bda684a', // مَ
  'a1be9aea6', // فَ
  'a1cda69dd', // مُ
  'a1ce566fe', // قُ
  'a1ce9b039', // فُ
  'a1cf7b8e4', // سَ
  'a1dd11acc', // جُ
  'a1dda6b70', // مِ
  'a1de56891', // قَ
  'a1deab2b2', // ضُ
  'a1df7ba77', // سُ
  'a1e02b798', // ظُ
  'a1ed11c5f', // جَ
  'a1eeab445', // ضَ
  'a1eeefd80', // صِ
  'a1f02b92b', // ظَ
  'a22f7c256', // سِ
  'a23d66779', // لِ
  'a27e5784f', // قِ
  'a28fa0a5f', // زِ
  'a2cdbbfc5', // بِ
  'a2d02cf35', // ظِ
  'a30ead09b', // ضِ
  'a34d13f01', // جِ
  'a35e9d794', // فِ
  'a36fffca4', // رِ
  'a3ae66b0a', // دِ
  'a3cd68ed4', // لُ
  'a3ce66e30', // دَ
  'a3cef2cba', // صَ
  'a3d000616', // رَ
  'a3dd69067', // لَ
  'a3ddbda88', // بُ
  'a3de66fc3', // دُ
  'a3def2e4d', // صُ
  'a3dfa2b6e', // زُ
  'a3e0007a9', // رُ
  'a3edbdc1b', // بَ
  'a3efa2d01', // زَ
  'a5bd8fe38', // هَ
  'a5cd8ffcb', // هُ
  'a5cde49ec', // ثَ
  'a5dde4b7f', // ثُ
  'a5deb5344', // شُ
  'a5dfc2ca0', // ذُ
  'a5e143186', // غُ
  'a5eeb54d7', // شَ
  'a5efc2e33', // ذَ
  'a5f143319', // غَ
  'a60e29973', // خِ
  'a61e84e06', // كِ
  'a64eb5e49', // شِ
  'a670737ec', // عِ
  'a69d91442', // هِ
  'a6aeda652', // طِ
  'a6ecf5bb8', // حِ
  'a6fd5104b', // نِ
  'a72de6c8e', // ثِ
  'a78f39897', // تِ
  'a79145c07', // غِ
  'a7be876f4', // كَ
  'a7ccf71c2', // حَ
  'a7cd524c2', // نُ
  'a7ce87887', // كُ
  'a7cedc2a8', // طَ
  'a7cfc5d6d', // ذِ
  'a7d075a8e', // عَ
  'a7dcf7355', // حُ
  'a7dd52655', // نَ
  'a7de2c71a', // خُ
  'a7dedc43b', // طُ
  'a7df3a076', // تُ
  'a7e075c21', // عُ
  'a7ee2c8ad', // خَ
  'a7ef3a209', // تَ
  'a00f6a0c7', // قِطٌّ
  'a025eed3e', // نَهْرٍ
  'a035eeed1', // نَهْرٌ
  'a0522104c', // تُفَّاحٌ
  'a063862de', // بَابًا
  'a0a39549b', // شَجَرَةٌ
  'a0e5f15ae', // حِصَانٌ
  'a10f2ec6e', // طَائِرٌ
  'a17b04e6e', // وَرَقٌ
  'a18324cf3', // دَوْرٌ
  'a1f352291', // مَرِيضٌ
  'a1f96d340', // كُرَّاسَةٌ
  'a21308c5a', // تَاجٌ
  'a2299e458', // مُعَلِّمٌ
  'a247dab79', // نَهْرًا
  'a2ede6d96', // جَزَرٌ
  'a315aee85', // مُوسَى
  'a31e478d3', // مِجْرَفَةٌ
  'a36ec1fec', // لَفْظٌ
  'a38442503', // نُورٌ
  'a3b55be56', // خَرُوفٌ
  'a3d413a93', // مَكْتَبٌ
  'a4274676f', // كَبِيرٌ
  'a4f12ee4a', // وَلَدٌ
  'a5012efdd', // وَلَدٍ
  'a55ee1b44', // قَلَمًا
  'a59a2cf4d', // غَابَةٌ
  'a5e73adb2', // بَيْتٍ
  'a5f73af45', // بَيْتٌ
  'a5f83f484', // سَحَابٌ
  'a60a8ab02', // خُبْزٌ
  'a6171974a', // مَاءٌ
  'a622f5bde', // دَلْوٌ
  'a674eb7cd', // سَمَاءٌ
  'a91723961', // رَئِيسٌ
  'a918f10d5', // جُزْءٌ
  'a92475d46', // بَيْضَةٌ
  'a92bb28c0', // سَمَكٌ
  'a9e682a62', // ذَهَبٌ
  'a9f593bb4', // قِطَّةٌ
  'aa2ae12be', // وَجْهٌ
  'aa488869d', // نَمْلَةٌ
  'aa508a825', // بَيْتًا
  'aa6a08f1a', // يَدٌ
  'aa77f2d02', // زَهْرَةٌ
  'aa8387704', // حَمَّامٌ
  'aaf253b59', // يَمَامَةٌ
  'ab29ba090', // بَطَّةٌ
  'ab88e5b73', // صَقْرٌ
  'abb32688c', // كِتَابٍ
  'abc326a1f', // كِتَابٌ
  'abc777ec9', // رَمْلٌ
  'ac2e87902', // أَسَدٌ
  'ac3a9ad8c', // عِنَبٌ
  'acb523f53', // كِتَابًا
  'acb892a0b', // لَيْمُونٌ
  'ad142b98c', // جَدَّةٌ
  'ad458208c', // مَدْرَسَةٌ
  'ad676782e', // عَصَا
  'ad91a6b52', // مَوْزٌ
  'adaac7319', // عَظْمٌ
  'adbb2a420', // جَمَلٌ
  'adf6eb819', // رِيشَةٌ
  'adfce94e0', // ضِفْدَعٌ
  'ae1bd4141', // هِلَالٌ
  'ae333b3e2', // دُبٌّ
  'ae7228d95', // سُلَّمٌ
  'ae73478f3', // شَمْسٌ
  'ae7b717a4', // وَلَدًا
  'ae99a4f40', // وَرْدَةٌ
  'aea8926d7', // ظَبْيٌ
  'aeb65ab23', // لَبَنٌ
  'aec3fe4e4', // مَسْجِدٌ
  'aecaec748', // بَابٌ
  'aedaec8db', // بَابٍ
  'af161554e', // ثَوْبٌ
  'afcd89bea', // قَلَمٌ
  'afcffffe2', // فِيلٌ
  'afdd89d7d', // قَلَمٍ
]);

/** Where reviewed clips are hosted; '' means no audio is served at all. */
export const ARABIC_AUDIO_BASE_URL: string = 'https://app.iqrra.com/arabic-audio';

export const arabicClipAudible = (slug: string, reviewed: ReadonlySet<string>, baseUrl: string): boolean =>
  baseUrl !== '' && reviewed.has(slug);

export const arabicClipUrl = (slug: string, baseUrl: string): string =>
  `${baseUrl.replace(/\/+$/, '')}/${slug}.mp3`;

/** True only when every slug is audible (and there is at least one): a row of speakers must not be partial, or the missing one points at the answer. */
export const allClipsAudible = (slugs: readonly string[], reviewed: ReadonlySet<string>, baseUrl: string): boolean =>
  slugs.length > 0 && slugs.every(s => arabicClipAudible(s, reviewed, baseUrl));
