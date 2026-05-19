// Code de filtrage corrigé à utiliser pour remplacer la section défectueuse

// Remplacer la section useEffect du filtrage par ce code :

useEffect(() => {
  let filtered = { ...kanban };
  
  // Filtrer par projet
  if (selectedProjectId) {
    filtered = {
      todo: filtered.todo.filter(task => {
        const projectId = typeof task.project === 'object' ? task.project?._id : task.project;
        return projectId === selectedProjectId;
      }),
      inprogress: filtered.inprogress.filter(task => {
        const projectId = typeof task.project === 'object' ? task.project?._id : task.project;
        return projectId === selectedProjectId;
      }),
      blocked: filtered.blocked.filter(task => {
        const projectId = typeof task.project === 'object' ? task.project?._id : task.project;
        return projectId === selectedProjectId;
      }),
      done: filtered.done.filter(task => {
        const projectId = typeof task.project === 'object' ? task.project?._id : task.project;
        return projectId === selectedProjectId;
      })
    };
  }
  
  // Filtrer par utilisateur
  if (selectedUserId) {
    const selectedMember = members.find(m => m._id === selectedUserId);
    if (selectedMember) {
      const memberInitials = `${selectedMember.firstName?.[0] || ''}${selectedMember.lastName?.[0] || ''}`.toUpperCase();
      filtered = {
        todo: filtered.todo.filter(task => task.assignee === memberInitials),
        inprogress: filtered.inprogress.filter(task => task.assignee === memberInitials),
        blocked: filtered.blocked.filter(task => task.assignee === memberInitials),
        done: filtered.done.filter(task => task.assignee === memberInitials)
      };
    }
  }
  
  setFilteredKanban(filtered);
}, [kanban, selectedProjectId, selectedUserId, members]);
