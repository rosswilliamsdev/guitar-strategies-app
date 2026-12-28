"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  Search,
  Users,
  Eye,
  EyeOff,
  CheckCircle,
  XCircle,
  GraduationCap,
  Trash2,
  Loader2,
  AlertTriangle,
  Edit,
  X,
  Save,
  Mail
} from "lucide-react";
import { updateStudentByTeacherSchema, UpdateStudentByTeacherData } from "@/lib/validations";

export interface Student {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
  studentProfile: {
    id: string;
    userId: string;
    goals: string | null;
    instrument: string;
    isActive: boolean;
    teacher: {
      id: string;
      user: {
        name: string;
        email: string;
      };
    };
  } | null;
}

interface ManageStudentsProps {
  students: Student[];
}

export function ManageStudents({ students }: ManageStudentsProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState("");
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [studentToDelete, setStudentToDelete] = useState<Student | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Student details modal state
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [studentToView, setStudentToView] = useState<Student | null>(null);

  // Edit mode state for details modal
  const [isEditMode, setIsEditMode] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editForm, setEditForm] = useState<UpdateStudentByTeacherData>({
    name: "",
    email: "",
    isActive: true,
    instrument: "",
    goals: "",
  });

  // Invitation state
  const [isSendingInvite, setIsSendingInvite] = useState(false);
  const [inviteButtonDisabled, setInviteButtonDisabled] = useState(false);

  const filteredStudents = students.filter(student =>
    student.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    student.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
    student.studentProfile?.teacher?.user?.name?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const toggleStudentStatus = async (studentId: string, currentStatus: boolean) => {
    try {
      const response = await fetch(`/api/admin/students/${studentId}/toggle`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ isActive: !currentStatus }),
      });

      if (response.ok) {
        // No need for reload - API route handles revalidatePath()
      }
    } catch (error) {
      console.error('Error toggling student status:', {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      });
    }
  };

  const handleDeleteClick = (student: Student) => {
    setStudentToDelete(student);
    setDeleteModalOpen(true);
  };

  const handleSendInvite = async () => {
    if (!studentToView?.studentProfile) return;

    setIsSendingInvite(true);
    try {
      const response = await fetch(
        `/api/students/${studentToView.studentProfile.id}/send-invite`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to send invitation");
      }

      const result = await response.json();
      console.log("Invitation sent from student details modal", {
        studentId: studentToView.studentProfile.id,
        flowType: result.flowType,
      });

      toast({
        title: "Invitation Sent",
        description: `Invitation email sent to ${studentToView.email}`,
      });

      // Disable button for 5 seconds to prevent spam
      setInviteButtonDisabled(true);
      setTimeout(() => {
        setInviteButtonDisabled(false);
      }, 5000);
    } catch (error) {
      console.error("Error sending invitation from student details modal", {
        error: error instanceof Error ? error.message : String(error),
        studentId: studentToView?.studentProfile?.id,
      });
      toast({
        title: "Error",
        description:
          error instanceof Error ? error.message : "Failed to send invitation",
        variant: "destructive",
      });
    } finally {
      setIsSendingInvite(false);
    }
  };

  const handleViewDetails = (student: Student) => {
    setStudentToView(student);
    // Initialize edit form with current student data
    if (student.studentProfile) {
      setEditForm({
        name: student.name,
        email: student.email,
        isActive: student.studentProfile.isActive,
        instrument: student.studentProfile.instrument,
        goals: student.studentProfile.goals || "",
      });
    }
    setIsEditMode(false); // Reset to view mode
    setDetailsModalOpen(true);
  };

  const handleEditClick = () => {
    setIsEditMode(true);
  };

  const handleCancelEdit = () => {
    setIsEditMode(false);
    // Reset form to original data
    if (studentToView?.studentProfile) {
      setEditForm({
        name: studentToView.name,
        email: studentToView.email,
        isActive: studentToView.studentProfile.isActive,
        instrument: studentToView.studentProfile.instrument,
        goals: studentToView.studentProfile.goals || "",
      });
    }
  };

  const handleSaveEdit = async () => {
    if (!studentToView?.studentProfile) return;

    try {
      setIsSaving(true);

      // Validate with Zod
      const validatedData = updateStudentByTeacherSchema.parse(editForm);

      // Use studentProfile.id (not user.id) for the API call
      const response = await fetch(`/api/students/${studentToView.studentProfile.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(validatedData),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to update student");
      }

      // Refresh the page to show updated data
      toast({
        title: "Success",
        description: "Student profile updated successfully",
      });

      // No need for reload - API route handles revalidatePath()
    } catch (error) {
      console.error("Error saving student profile:", {
        error: error instanceof Error ? error.message : String(error),
      });
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to update student profile",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!studentToDelete) return;

    setIsDeleting(true);
    try {
      const response = await fetch(
        `/api/admin/students/${studentToDelete.id}`,
        {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
          },
        }
      );

      if (response.ok) {
        toast.success(
          `${studentToDelete.name} has been successfully removed from the system.`
        );
        // No need for reload - API route handles revalidatePath()
      } else {
        const error = await response.json();
        toast.error(error instanceof Error ? error.message : "Failed to delete student");
      }
    } catch (error) {
      console.error('Error deleting student:', {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      });
      toast.error("An unexpected error occurred while deleting the student");
    } finally {
      setIsDeleting(false);
      setDeleteModalOpen(false);
      setStudentToDelete(null);
    }
  };


  return (
    <div className="space-y-6">
      {/* Search and Stats */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="relative min-w-40 flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
            <Input
              placeholder="Search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-muted-foreground">
            <span>{filteredStudents.length} students</span>
            <span>{filteredStudents.filter(s => s.studentProfile?.isActive).length} active</span>
          </div>
        </div>
      </Card>

      {/* Students List */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filteredStudents.map((student) => {
          const profile = student.studentProfile;
          const isActive = profile?.isActive ?? true;

          return (
            <Card
              key={student.id}
              className="p-4 cursor-pointer hover:shadow-md transition-shadow"
            >
              <div
                className="space-y-3"
                onClick={() => handleViewDetails(student)}
              >
                {/* Header */}
                <div className="flex items-start justify-between">
                  <div className="min-w-0 flex-1 break-words">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-foreground">
                        {student.name}
                      </h3>
                      <div
                        className="flex gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          size="sm"
                          variant={isActive ? "secondary" : "primary"}
                          onClick={() =>
                            toggleStudentStatus(student.id, isActive)
                          }
                        >
                          {isActive ? (
                            <>
                              <EyeOff className="h-3 w-3 mr-1" />
                              Deactivate
                            </>
                          ) : (
                            <>
                              <Eye className="h-3 w-3 mr-1" />
                              Activate
                            </>
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => handleDeleteClick(student)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {student.email}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Joined {new Date(student.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                {/* Student Details */}
                {profile?.instrument && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      Instrument:
                    </span>
                    <Badge className="text-xs bg-background border">
                      {profile.instrument}
                    </Badge>
                  </div>
                )}

              </div>
            </Card>
          );
        })}
      </div>

      {filteredStudents.length === 0 && (
        <Card className="p-8 text-center">
          <Users className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
          <h3 className="text-lg font-semibold text-foreground mb-2">
            No students found
          </h3>
          <p className="text-muted-foreground">
            {students.length === 0 
              ? "No students have registered yet."
              : "Try adjusting your search criteria."
            }
          </p>
        </Card>
      )}

      {/* Student Details Modal */}
      <Dialog open={detailsModalOpen} onOpenChange={setDetailsModalOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-primary" />
              Student Details
            </DialogTitle>
            <DialogDescription>
              Complete information about this student&apos;s profile and learning journey
            </DialogDescription>
          </DialogHeader>
          
          {studentToView && (
            <div className="space-y-6 py-4">
              {/* Basic Information */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold border-b pb-2">Basic Information</h3>
                {!isEditMode ? (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Full Name</label>
                      <p className="text-sm">{studentToView.name}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Email</label>
                      <p className="text-sm">{studentToView.email}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Status</label>
                      <div className="flex items-center gap-2">
                        {studentToView.studentProfile?.isActive ? (
                          <>
                            <CheckCircle className="h-4 w-4 text-green-600" />
                            <span className="text-sm text-green-600">Active</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="h-4 w-4 text-red-600" />
                            <span className="text-sm text-red-600">Inactive</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Joined</label>
                      <p className="text-sm">{new Date(studentToView.createdAt).toLocaleDateString()}</p>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="edit-name">Full Name</Label>
                      <Input
                        id="edit-name"
                        value={editForm.name}
                        onChange={(e) =>
                          setEditForm({ ...editForm, name: e.target.value })
                        }
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label htmlFor="edit-email">Email</Label>
                      <Input
                        id="edit-email"
                        type="email"
                        value={editForm.email}
                        onChange={(e) =>
                          setEditForm({ ...editForm, email: e.target.value })
                        }
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label htmlFor="edit-status">Status</Label>
                      <div className="flex items-center space-x-2 mt-2">
                        <Switch
                          id="edit-status"
                          checked={editForm.isActive}
                          onCheckedChange={(checked) =>
                            setEditForm({ ...editForm, isActive: checked })
                          }
                        />
                        <span className="text-sm">{editForm.isActive ? "Active" : "Inactive"}</span>
                      </div>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Joined</label>
                      <p className="text-sm mt-2">{new Date(studentToView.createdAt).toLocaleDateString()}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Learning Information */}
              {studentToView.studentProfile && (
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold border-b pb-2">Learning Information</h3>
                  {!isEditMode ? (
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-sm font-medium text-muted-foreground">Instrument</label>
                        <div className="flex items-center gap-2">
                          <Badge className="bg-background border">
                            {studentToView.studentProfile.instrument}
                          </Badge>
                        </div>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-muted-foreground">Teacher</label>
                        <p className="text-sm">
                          {studentToView.studentProfile.teacher
                            ? studentToView.studentProfile.teacher.user.name
                            : 'No teacher assigned'
                          }
                        </p>
                      </div>
                      <div className="col-span-2">
                        <label className="text-sm font-medium text-muted-foreground">Learning Goals</label>
                        <p className="text-sm mt-1 p-3 bg-muted rounded-lg">
                          {studentToView.studentProfile.goals || 'No goals specified'}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="edit-instrument">Instrument</Label>
                        <Input
                          id="edit-instrument"
                          value={editForm.instrument}
                          onChange={(e) =>
                            setEditForm({ ...editForm, instrument: e.target.value })
                          }
                          className="mt-1"
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium text-muted-foreground">Teacher</label>
                        <p className="text-sm mt-2">
                          {studentToView.studentProfile.teacher
                            ? studentToView.studentProfile.teacher.user.name
                            : 'No teacher assigned'
                          }
                        </p>
                      </div>
                      <div className="col-span-2">
                        <Label htmlFor="edit-goals">Learning Goals</Label>
                        <Textarea
                          id="edit-goals"
                          value={editForm.goals || ""}
                          onChange={(e) =>
                            setEditForm({ ...editForm, goals: e.target.value })
                          }
                          placeholder="Enter student's learning goals..."
                          rows={3}
                          className="mt-1"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            {!isEditMode ? (
              <>
                {/* Show Send Invitation button if student has email */}
                {studentToView?.email && (
                  <Button
                    variant="primary"
                    onClick={handleSendInvite}
                    disabled={isSendingInvite || inviteButtonDisabled}
                  >
                    {isSendingInvite ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Sending...
                      </>
                    ) : (
                      <>
                        <Mail className="h-4 w-4 mr-2" />
                        Send Invitation Email
                      </>
                    )}
                  </Button>
                )}
                <Button
                  variant="secondary"
                  onClick={handleEditClick}
                >
                  <Edit className="h-4 w-4 mr-2" />
                  Edit
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setDetailsModalOpen(false)}
                >
                  Close
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="secondary"
                  onClick={handleCancelEdit}
                  disabled={isSaving}
                >
                  <X className="h-4 w-4 mr-2" />
                  Cancel
                </Button>
                <Button
                  onClick={handleSaveEdit}
                  disabled={isSaving}
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4 mr-2" />
                      Save Changes
                    </>
                  )}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <Dialog open={deleteModalOpen} onOpenChange={setDeleteModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-red-600" />
              Delete Student Account
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{" "}
              <strong>{studentToDelete?.name}</strong>&apos;s account?
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <p className="text-sm text-red-800 font-medium mb-2">
                This action will permanently delete:
              </p>
              <ul className="text-sm text-red-700 space-y-1 ml-4">
                <li>• The student&apos;s account and profile</li>
                <li>• All lessons associated with this student</li>
                <li>• All checklist progress and completion data</li>
                <li>• All recurring lesson bookings</li>
              </ul>
              <p className="text-sm text-red-800 mt-2">
                Invoices are kept, with the student&apos;s name and email on them.
              </p>
            </div>
            
            {studentToDelete?.studentProfile?.teacher && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <p className="text-sm text-blue-800 font-medium">
                  📚 Currently assigned to teacher: {studentToDelete.studentProfile.teacher.user.name}
                </p>
              </div>
            )}
            
            <p className="text-sm text-muted-foreground">
              <strong>This action cannot be undone.</strong> Please ensure you have backed up any necessary data before proceeding.
            </p>
          </div>

          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => setDeleteModalOpen(false)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteConfirm}
              disabled={isDeleting}
            >
              {isDeleting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Deleting...
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete Student
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}