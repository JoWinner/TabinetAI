import { useState } from "react";

import { Trash2 } from "lucide-react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import { Task } from "@/types/tabinet";

interface Props {
  task: Task;
  deleteTask: (id: string) => void;
  updateTask: (id: string, taskColumnId: string, content: string) => void;
}

function TaskCard({ task, deleteTask, updateTask }: Props) {
  const [editMode, setEditMode] = useState(false);

  const {
    setNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: {
      type: "Task",
      task,
    },
    disabled: editMode,
  });

  const style = {
    transition,
    transform: CSS.Transform.toString(transform),
  };

  const toggleEditMode = () => {
    setEditMode((prev) => !prev);
  };

  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="
        opacity-30
        bg-[#feffff] dark:bg-gray-900 p-2.5 h-[100px] min-h-[100px] items-center flex text-left rounded-xl border-2 border-primary  cursor-grab relative
      "
      />
    );
  }

  if (editMode) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        {...attributes}
        {...listeners}
        className="bg-gray-300 dark:bg-gray-700 p-2.5 h-[100px] min-h-[100px] items-center flex text-left  rounded-xl hover:ring-2 hover:ring-inset hover:ring-primary cursor-grab relative "
      >
        <textarea
          className="
        h-[90%]
        w-full resize-none border-none rounded bg-transparent text-black dark:text-white focus:outline-none
        "
          value={task.content}
          aria-label="Task description"
          autoFocus
          placeholder="Task content here"
          onBlur={toggleEditMode}
          onKeyDown={(e) => {
            if (e.key === "Enter" && e.shiftKey) {
              toggleEditMode();
            }
          }}
          onChange={(e) =>
            updateTask(task.id, task.taskColumnId, e.target.value)
          }
        />
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={toggleEditMode}
      data-task-id={task.id}
      onKeyDown={event => {
        if (event.key === 'Enter' && event.target === event.currentTarget) {
          event.preventDefault();
          toggleEditMode();
        } else listeners?.onKeyDown?.(event);
      }}
      aria-label={`Task: ${task.content}`}
      className="bg-[#feffff] dark:bg-gray-900 p-2.5 h-[100px] min-h-[100px] items-center flex text-left rounded-xl hover:ring-2 hover:ring-inset hover:ring-primary cursor-grab relative task"
    >
      <p className="my-auto h-[90%] w-full overflow-y-auto overflow-x-hidden whitespace-pre-wrap">
        {task.content}
      </p>

        <button
          aria-label="Delete task"
          title="Delete task"
          onPointerDown={event => event.stopPropagation()}
          onClick={event => {
            event.stopPropagation();
            deleteTask(task.id);
          }}
          className="task-remove"
        >
          <Trash2 size={15} />
        </button>
    </div>
  );
}

export default TaskCard;
