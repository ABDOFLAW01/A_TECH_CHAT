import { api } from '../services/api'

export async function uploadFileInChunks(file, {
  purpose,
  messageId,
  chatId,
  communityId,
  uploadId: existingUploadId,
  onUploadId,
  onProgress,
  signal,
} = {}) {
  let uploadId = existingUploadId
  let state
  if (uploadId) {
    ({ data: state } = await api.get(`/api/uploads/${uploadId}`, { signal }))
    if (state.fileSize !== file.size) {
      throw new Error('الملف المحدد لا يطابق جلسة الرفع السابقة')
    }
  } else {
    const { data } = await api.post('/api/uploads/init', {
      purpose,
      messageId,
      chatId,
      communityId,
      fileName: file.name,
      mimeType: file.type,
      fileSize: file.size,
    }, { signal })
    uploadId = data.uploadId
    onUploadId?.(uploadId)
    state = data
  }

  if (state.status !== 'ready') {
    let offset = state.uploadedBytes || 0
    let chunkIndex = Math.floor(offset / state.chunkSize)
    while (offset < file.size) {
      const end = Math.min(offset + state.chunkSize, file.size)
      const chunk = file.slice(offset, end)
      let retries = 0
      while (true) {
        try {
          const { data } = await api.post(
            `/api/uploads/${uploadId}/chunks/${chunkIndex}`,
            chunk,
            {
              signal,
              headers: {
                'Content-Type': 'application/octet-stream',
                'Content-Range': `bytes ${offset}-${end - 1}/${file.size}`,
              },
              timeout: 0,
              transformRequest: [(body) => body],
            },
          )
          offset = data.uploadedBytes
          break
        } catch (error) {
          if (signal?.aborted || retries >= 3) throw error
          retries += 1
          const { data: current } = await api.get(`/api/uploads/${uploadId}`, { signal })
          offset = current.uploadedBytes
          if (current.status !== 'uploading') throw error
          if (offset < end) {
            await new Promise((resolve) => setTimeout(resolve, Math.min(250 * (2 ** retries), 1500)))
          }
          chunkIndex = Math.floor(offset / state.chunkSize)
          if (offset >= end) break
        }
      }
      chunkIndex = Math.floor(offset / state.chunkSize)
      onProgress?.(Math.floor((offset / file.size) * 100))
    }
    await api.post(`/api/uploads/${uploadId}/complete`, null, { signal })
  }
  return uploadId
}
