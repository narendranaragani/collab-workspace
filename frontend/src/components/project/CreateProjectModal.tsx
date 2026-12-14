import { ProjectFormModal } from './ProjectFormModal';

interface CreateProjectModalProps {
  open: boolean;
  workspaceId: string;
  onClose: () => void;
  onCreated?: (projectName: string) => void;
}

export function CreateProjectModal({
  open,
  workspaceId,
  onClose,
  onCreated,
}: CreateProjectModalProps) {
  return (
    <ProjectFormModal
      open={open}
      mode="create"
      workspaceId={workspaceId}
      onClose={onClose}
      onSaved={(project) => onCreated?.(project.name)}
    />
  );
}
