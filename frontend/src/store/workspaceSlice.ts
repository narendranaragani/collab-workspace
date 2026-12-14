import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { logout } from './authSlice';

interface WorkspaceUiState {
  activeWorkspaceId: string | null;
}

const initialState: WorkspaceUiState = {
  activeWorkspaceId: null,
};

const workspaceSlice = createSlice({
  name: 'workspace',
  initialState,
  reducers: {
    setActiveWorkspaceId: (state, action: PayloadAction<string | null>) => {
      state.activeWorkspaceId = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(logout, (state) => {
      state.activeWorkspaceId = null;
    });
  },
});

export const { setActiveWorkspaceId } = workspaceSlice.actions;
export default workspaceSlice.reducer;
