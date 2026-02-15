import axios from 'axios';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const getAuthHeader = () => {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export const inspectionService = {
  async list(status = null) {
    const params = status ? { status } : {};
    const response = await axios.get(`${API}/inspections`, {
      headers: getAuthHeader(),
      params
    });
    return response.data;
  },

  async get(id) {
    const response = await axios.get(`${API}/inspections/${id}`, {
      headers: getAuthHeader()
    });
    return response.data;
  },

  async create(data) {
    const response = await axios.post(`${API}/inspections`, data, {
      headers: getAuthHeader()
    });
    return response.data;
  },

  async update(id, data) {
    const response = await axios.patch(`${API}/inspections/${id}`, data, {
      headers: getAuthHeader()
    });
    return response.data;
  },

  async analyze(id) {
    const response = await axios.post(`${API}/inspections/${id}/analyze`, {}, {
      headers: getAuthHeader()
    });
    return response.data;
  }
};

export const propertyService = {
  async create(data) {
    const response = await axios.post(`${API}/properties`, data, {
      headers: getAuthHeader()
    });
    return response.data;
  }
};

export const roomService = {
  async create(data) {
    const response = await axios.post(`${API}/rooms`, data, {
      headers: getAuthHeader()
    });
    return response.data;
  },

  async get(id) {
    const response = await axios.get(`${API}/rooms/${id}`, {
      headers: getAuthHeader()
    });
    return response.data;
  },

  async updateStatus(roomId, status, note = null) {
    const response = await axios.patch(`${API}/rooms/${roomId}/status`, 
      { status, note },
      { headers: getAuthHeader() }
    );
    return response.data;
  },

  async markNoDefects(roomId, note = null) {
    return this.updateStatus(roomId, 'no_defects', note);
  },

  async reopen(roomId) {
    return this.updateStatus(roomId, 'open');
  }
};

export const mediaService = {
  async upload(roomId, file) {
    const formData = new FormData();
    formData.append('room_id', roomId);
    formData.append('file', file);

    const response = await axios.post(`${API}/media/upload`, formData, {
      headers: {
        ...getAuthHeader(),
        'Content-Type': 'multipart/form-data'
      }
    });
    return response.data;
  },

  async uploadToFinding(inspectionId, file) {
    const formData = new FormData();
    formData.append('inspection_id', inspectionId);
    formData.append('file', file);

    const response = await axios.post(`${API}/media/upload-evidence`, formData, {
      headers: {
        ...getAuthHeader(),
        'Content-Type': 'multipart/form-data'
      }
    });
    return response.data;
  }
};

export const findingService = {
  async create(data) {
    const response = await axios.post(`${API}/findings`, data, {
      headers: getAuthHeader()
    });
    return response.data;
  },

  async update(id, data) {
    const response = await axios.patch(`${API}/findings/${id}`, data, {
      headers: getAuthHeader()
    });
    return response.data;
  },

  async delete(id) {
    const response = await axios.delete(`${API}/findings/${id}`, {
      headers: getAuthHeader()
    });
    return response.data;
  }
};

export const reviewService = {
  async create(data) {
    const response = await axios.post(`${API}/reviews`, data, {
      headers: getAuthHeader()
    });
    return response.data;
  }
};

export const reportService = {
  async generate(inspectionId) {
    const response = await axios.post(`${API}/reports/generate/${inspectionId}`, {}, {
      headers: getAuthHeader()
    });
    return response.data;
  }
};

// Evidence-first findings service
export const evidenceFindingService = {
  async create(data) {
    const response = await axios.post(`${API}/evidence-findings`, data, {
      headers: getAuthHeader()
    });
    return response.data;
  },

  async getByInspection(inspectionId) {
    const response = await axios.get(`${API}/inspections/${inspectionId}/evidence-findings`, {
      headers: getAuthHeader()
    });
    return response.data;
  },

  async updateReviewer(findingId, reviewerData) {
    const response = await axios.patch(`${API}/evidence-findings/${findingId}/reviewer`, reviewerData, {
      headers: getAuthHeader()
    });
    return response.data;
  }
};