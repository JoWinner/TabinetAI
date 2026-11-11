import { useMemo, useState } from "react";

import { SortableContext, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Plus, X } from "lucide-react";

import { TaskColumn, Task } from "@/types/tabinet";
import TaskCard from "./task-card";

interface Props {
  taskColumn: TaskColumn;
  deleteTaskColumn: (id: string) => void;
  updateTaskColumn: (id: string, title: string) => void;

  createTask: (taskColumnId: string) => void;
  updateTask: (id: string, taskColumnId: string, content: string) => void;
  deleteTask: (id: string) => void;
  tasks: Task[];
}

function TaskContainer({
  taskColumn,
  deleteTaskColumn,
  updateTaskColumn,
  createTask,
  tasks,
  deleteTask,
  updateTask,
}: Props) {
  const [editMode, setEditMode] = useState(false);

  const tasksIds = useMemo(() => {
    return tasks.map((task) => task.id);
  }, [tasks]);

  const {
    setNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: taskColumn.id,
    data: {
      type: "TaskColumn",
      taskColumn,
    },
    disabled: editMode,
  });

  const style = {
    transition,
    transform: CSS.Transform.toString(transform),
  };

  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="
        bg-[#b3aeae] dark:bg-gray-900 opacity-40
      border-2
      border-primary
      w-[350px]
      h-[500px]
      max-h-[500px]
      rounded-lg
      flex
      flex-col
      "
      ></div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-task-column-id={taskColumn.id}
      className="
      task-lane
  w-[350px]
  h-[500px]
  max-h-[500px]
  rounded-lg
  flex
  flex-col
  "
    >
      {/* Column title */}
      <div
        {...attributes}
        {...listeners}
        onClick={() => {
          setEditMode(true);
        }}
        className="
      task-lane-heading
      text-md
      h-[50px]
      cursor-grab
      rounded-lg
      rounded-b-none
      p-3
      font-bold
      flex
      items-center
      justify-between
      "
      >
        <div className="flex flex-row items-center justify-between  gap-2">
          <span className="task-lane-count">
            {tasks.length}
          </span>
          {!editMode && taskColumn.title}
          {editMode && (
            <input
              className="w-3/4 px-2 mr-8 appearance-none bg-transparent border-t-0 border-l-0 border-r-0 font-medium focus:outline-none focus:ring-0 border-b border-gray-400 text-lg"
              value={taskColumn.title}
              aria-label="Board column name"
              onChange={(e) => updateTaskColumn(taskColumn.id, e.target.value)}
              autoFocus
              onBlur={() => {
                setEditMode(false);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                setEditMode(false);
              }}
            />
          )}
        </div>
        <button
          aria-label={`Delete ${taskColumn.title} column`}
          title="Delete column"
          onPointerDown={event => event.stopPropagation()}
          onClick={event => {
            event.stopPropagation();
            deleteTaskColumn(taskColumn.id);
          }}
          className="task-lane-close"
        >
          <X size={16} />
        </button>
      </div>

      {/* Column task container */}
      <div className="flex flex-grow flex-col gap-4 p-2 overflow-x-hidden overflow-y-auto">
        <SortableContext items={tasksIds}>
          {tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              deleteTask={deleteTask}
              updateTask={updateTask}
            />
          ))}
        </SortableContext>
      </div>
      {/* Column footer */}
      <button
        className="task-lane-add"
        onClick={() => {
          createTask(taskColumn.id);
        }}
      >
        <Plus size={16} />
        Add task
      </button>
    </div>
  );
}

export default TaskContainer;
