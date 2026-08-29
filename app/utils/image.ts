/**
 * Сжимает фото до превью карточки прайса: длинная сторона максимум `max` px,
 * JPEG с потерями. Телефонное фото 4000×3000 иначе легло бы в базу
 * многомегабайтной строкой ради иконки размером с почтовую марку.
 */
export function resizeImage(file: File, max = 640, quality = 0.75): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      const scale = Math.min(1, max / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      const ctx = canvas.getContext('2d')
      if (!ctx) { reject(new Error('Canvas недоступен')); return }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      resolve(canvas.toDataURL('image/jpeg', quality))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Не удалось прочитать файл')) }
    img.src = url
  })
}
