import sharp from 'sharp';

// wide strips are pattern banners, not photos
const isPhoto = async (src: string) => {
  try { const { width, height } = await sharp(`public${src}`).metadata(); return !!width && !!height && width / height <= 2; } catch { return false; }
};

/** The photo a map card leads with: the first real one in the place's page, if it has one. */
export async function firstPhoto(body: string | undefined): Promise<string | undefined> {
  for (const m of body?.matchAll(/\((\/uploads\/[^)\s]+\.webp)\)/g) ?? []) if (await isPhoto(m[1])) return m[1];
}
