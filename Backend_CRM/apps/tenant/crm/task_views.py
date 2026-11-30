"""Widoki zadań agentów."""

from __future__ import annotations

from django.db.models import Q
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tenant.crm.calendar_views import _parse_dt
from apps.tenant.crm.pipeline_serializers import TaskSerializer
from apps.tenant.crm.models import Task
from apps.tenant.users.permissions import CrmAuthMixin, user_is_admin



def task_queryset():
    return Task.objects.select_related(
        "agent", "client", "property"
    ).order_by("is_completed", "due_date", "-id")


class TaskListCreateView(CrmAuthMixin, APIView):
    def get(self, request):
        qs = task_queryset()
        if not user_is_admin(request.user):
            qs = qs.filter(agent=request.user)

        completed = request.query_params.get("completed")
        if completed in {"1", "true", "True"}:
            qs = qs.filter(is_completed=True)
        elif completed in {"0", "false", "False"}:
            qs = qs.filter(is_completed=False)

        client_id = request.query_params.get("client")
        if client_id:
            qs = qs.filter(client_id=client_id)
        property_id = request.query_params.get("property")
        if property_id:
            qs = qs.filter(property_id=property_id)
        agent_id = request.query_params.get("agent")
        if agent_id:
            qs = qs.filter(agent_id=agent_id)
        # zakres terminu (np. do kalendarza): bierzemy tylko zadania z ustawionym terminem
        due_from = _parse_dt(request.query_params.get("due_from"))
        due_to = _parse_dt(request.query_params.get("due_to"))
        if due_from:
            qs = qs.filter(due_date__gte=due_from)
        if due_to:
            qs = qs.filter(due_date__lte=due_to)
        q = (request.query_params.get("q") or "").strip()
        if q:
            # każde wpisane słowo musi pasować do tytułu, opisu, klienta albo oferty
            for word in q.split():
                qs = qs.filter(
                    Q(title__icontains=word)
                    | Q(description__icontains=word)
                    | Q(client__first_name__icontains=word)
                    | Q(client__last_name__icontains=word)
                    | Q(property__title__icontains=word)
                )

        rows = list(qs[:300])
        return Response(
            {"results": TaskSerializer(rows, many=True).data, "count": len(rows)}
        )

    def post(self, request):
        data = dict(request.data)
        serializer = TaskSerializer(data=data)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data.get("agent") is None:
            serializer.validated_data["agent"] = request.user
        task = serializer.save()
        return Response(
            TaskSerializer(task_queryset().get(pk=task.pk)).data,
            status=status.HTTP_201_CREATED,
        )


class TaskDetailView(CrmAuthMixin, APIView):
    def _get(self, request, pk, *, write: bool = True):
        qs = task_queryset().filter(pk=pk)
        # admin może oglądać zadania innych agentów, ale zmienia tylko swoje
        if write or not user_is_admin(request.user):
            qs = qs.filter(agent=request.user)
        return qs.first()

    def get(self, request, pk):
        task = self._get(request, pk, write=False)
        if not task:
            return Response({"detail": "Nie znaleziono zadania."}, status=404)
        return Response(TaskSerializer(task).data)

    def patch(self, request, pk):
        task = self._get(request, pk)
        if not task:
            return Response({"detail": "Nie znaleziono zadania."}, status=404)
        serializer = TaskSerializer(task, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(TaskSerializer(task_queryset().get(pk=task.pk)).data)

    def delete(self, request, pk):
        task = self._get(request, pk)
        if not task:
            return Response({"detail": "Nie znaleziono zadania."}, status=404)
        task.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
