import axios from 'axios'

export async function rankWithML(env, payload) {
  try {
    const response = await axios.post(
      `${env.mlUrl}/rank-hospitals`,
      payload,
      { timeout: 8000 },
    )
    return {
      status: 'available',
      rankedCandidates: response.data?.ranked_candidates || [],
      warnings: response.data?.warnings || [],
      isExperimental: true,
    }
  } catch (error) {
    return {
      status: 'unavailable',
      rankedCandidates: [],
      warnings: ['Experimental ML ranking is unavailable. Rules-only ranking was used.'],
    }
  }
}

export async function mlHealth(env) {
  try {
    const response = await axios.get(`${env.mlUrl}/health`, { timeout: 5000 })
    return response.data
  } catch {
    return { status: 'unavailable', model_available: false }
  }
}
